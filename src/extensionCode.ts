import { ExtensionFile } from './types';

export const extensionFiles: ExtensionFile[] = [
  {
    name: "manifest.json",
    path: "manifest.json",
    language: "json",
    description: "Le fichier de configuration de l'extension Chrome (Manifest V3). Il déclare les permissions nécessaires (stockage, hôtes de domaine) et définit les scripts d'arrière-plan, d'interface utilisateur et de contenu.",
    content: `{
  "manifest_version": 3,
  "name": "TIMOCOM Auto-Refresher",
  "version": "1.2.5",
  "description": "Actualise et republie automatiquement toutes vos offres TIMOCOM (défilement fiable sur longues listes, boucle continue sans blocage, verrou 1-clic anti-doublons).",
  "permissions": [
    "storage",
    "activeTab",
    "alarms"
  ],
  "host_permissions": [
    "https://*.timocom.com/*"
  ],
  "action": {
    "default_popup": "popup.html",
    "default_icon": {
      "16": "icon.png",
      "48": "icon.png",
      "128": "icon.png"
    }
  },
  "background": {
    "service_worker": "background.js"
  },
  "content_scripts": [
    {
      "matches": [
        "https://*.timocom.com/*"
      ],
      "js": [
        "content.js"
      ],
      "run_at": "document_idle"
    }
  ],
  "icons": {
    "16": "icon.png",
    "48": "icon.png",
    "128": "icon.png"
  }
}`
  },
  {
    name: "content.js",
    path: "content.js",
    language: "javascript",
    description: "Le script principal qui s'exécute directement sur la page TIMOCOM. Il parcourt les lignes du tableau, simule le survol pour faire apparaître le crayon, clique dessus, attend l'ouverture du volet, puis valide l'offre avec protection anti-doublon stricte (clic unique verrouillé, tolérance au ralentissement en arrière-plan, signature immunisée contre les badges externes et jeton d'exécution unique).",
    content: `// Moteur d'automatisation TIMOCOM v1.2.5 avec défilement fiable et bouclier anti-doublons
let isRunning = false;
let activeRunId = 0;
let currentIntervalId = null;
let currentTimeoutId = null;
let currentDelayResolver = null;
let currentCycleIndex = 0;

// Mémoire anti-doublons intra-cycle / court terme (évite les doubles validations sans bloquer les cycles suivants)
const routeCooldownMap = new Map();
const logWriteQueue = [];
let isFlushingLogs = false;

// Configuration par défaut (sera surchargée par le stockage Chrome)
let config = {
  continuousLoop: true, // Recommence automatiquement à la 1ère ligne après la dernière
  pauseBetweenCyclesSeconds: 15, // Pause en secondes entre deux cycles complets
  cycleIntervalMinutes: 15,
  actionDelaySeconds: 2.5,
  autoIncrementDates: false,
  antiDuplicateShield: true, // Bouclier anti-doublons : 1 clic unique strict + verrouillage + anti-reprise intra-cycle
  actionType: "republish", // "republish" (Nouvelle publication) ou "save" (Enregistrer les modifications)
  routeCooldownSeconds: 25,
  rowSelector: "tr, [role='row'], .tc-table-row",
  pencilSelector: "button[title*='Modifier'], [aria-label*='Modifier'], .fa-pencil, .fa-edit, svg[class*='pencil']",
  publishButtonText: "Nouvelle publication"
};

// Charger la configuration
function loadConfig() {
  chrome.storage.local.get([
    'continuousLoop',
    'pauseBetweenCyclesSeconds',
    'cycleIntervalMinutes', 
    'actionDelaySeconds', 
    'autoIncrementDates',
    'antiDuplicateShield',
    'actionType',
    'rowSelector', 
    'pencilSelector', 
    'publishButtonText'
  ], (result) => {
    if (result.continuousLoop !== undefined) config.continuousLoop = Boolean(result.continuousLoop);
    if (result.pauseBetweenCyclesSeconds !== undefined) config.pauseBetweenCyclesSeconds = Number(result.pauseBetweenCyclesSeconds);
    if (result.cycleIntervalMinutes !== undefined) config.cycleIntervalMinutes = Number(result.cycleIntervalMinutes);
    if (result.actionDelaySeconds !== undefined) config.actionDelaySeconds = Number(result.actionDelaySeconds);
    if (result.autoIncrementDates !== undefined) config.autoIncrementDates = Boolean(result.autoIncrementDates);
    if (result.antiDuplicateShield !== undefined) config.antiDuplicateShield = Boolean(result.antiDuplicateShield);
    if (result.actionType !== undefined) config.actionType = result.actionType;
    if (result.rowSelector !== undefined) config.rowSelector = result.rowSelector;
    if (result.pencilSelector !== undefined) config.pencilSelector = result.pencilSelector;
    if (result.publishButtonText !== undefined) config.publishButtonText = result.publishButtonText;

    log("Config v1.2.5 chargée. Anti-doublons : " + (config.antiDuplicateShield ? "ACTIF (1-clic strict)" : "DÉSACTIVÉ") + " | Bouton : " + (config.actionType === 'save' ? "Enregistrer" : "Nouvelle publication") + " | Cycle : " + (config.continuousLoop ? "Continu" : "Unique"));
  });
}

// Écouter les messages du popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "start") {
    startAutomation();
    sendResponse({ status: "started" });
  } else if (request.action === "stop") {
    stopAutomation();
    sendResponse({ status: "stopped" });
  } else if (request.action === "status") {
    sendResponse({ isRunning: isRunning, currentCycle: currentCycleIndex, config: config });
  } else if (request.action === "updateConfig") {
    loadConfig();
    sendResponse({ status: "config_updated" });
  } else if (request.action === "triggerSingleCycle") {
    log("Cycle unique déclenché manuellement");
    activeRunId++;
    isRunning = true;
    runSingleCycle(activeRunId);
    sendResponse({ status: "cycle_triggered" });
  }
  return true;
});

function flushLogQueue() {
  if (isFlushingLogs || logWriteQueue.length === 0) return;
  isFlushingLogs = true;
  const batch = logWriteQueue.splice(0, logWriteQueue.length);
  chrome.storage.local.get({ logs: [] }, (result) => {
    let logs = result.logs || [];
    logs.push(...batch);
    if (logs.length > 300) {
      logs = logs.slice(logs.length - 300);
    }
    chrome.storage.local.set({ logs: logs }, () => {
      isFlushingLogs = false;
      if (logWriteQueue.length > 0) {
        flushLogQueue();
      }
    });
  });
}

function log(msg, type = "info") {
  const timestamp = new Date().toLocaleTimeString();
  const logItem = { timestamp, type, message: msg };
  console.log(\`[TIMOCOM Auto-Refresher] [\${type.toUpperCase()}] \`, msg);
  
  // Envoyer le log à l'extension
  chrome.runtime.sendMessage({
    action: "log",
    data: logItem
  }).catch(() => {
    // Ignorer si le popup est fermé
  });

  // Sauvegarder de façon séquentielle pour qu'aucun log ne soit écrasé
  logWriteQueue.push(logItem);
  flushLogQueue();
}

function isElementVisible(el) {
  if (!el || !el.isConnected) return false;
  try {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
  } catch (e) {
    return Boolean(el.offsetWidth > 0 && el.offsetHeight > 0);
  }
}

// Clic unique strict : n'émet JAMAIS deux événements click consécutifs
function singleClick(element) {
  if (!element || !element.isConnected) return false;
  try {
    if (typeof element.click === 'function') {
      element.click();
      return true;
    }
  } catch (e) {}
  try {
    const opts = { bubbles: true, cancelable: true, view: window };
    element.dispatchEvent(new MouseEvent('click', opts));
    return true;
  } catch (err) {}
  return false;
}

function safeClick(element) {
  return singleClick(element);
}

// Fonction pour ajuster automatiquement les dates de fin de chargement et déchargement
async function adjustEndDatesInForm() {
  log("Recherche des champs de date dans le formulaire...", "info");
  
  // Chercher le conteneur du volet/formulaire d'édition
  const panel = document.querySelector('#timocom-side-panel, [class*="side-panel"], [class*="drawer"], [class*="sidebar"], [role="dialog"], .tc-drawer, form, body') || document;
  
  // Récupérer tous les champs d'entrée de date dans le volet ou le document
  let allInputs = Array.from(panel.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])'));
  if (allInputs.length === 0) {
    allInputs = Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])'));
  }
  
  // Filtrer pour identifier les champs de dates (DD/MM/YYYY, DD.MM.YYYY ou avec attribute/class/type)
  let dateInputs = allInputs.filter(input => {
    const val = (input.value || input.getAttribute('placeholder') || "").trim();
    const name = (input.name || input.id || input.getAttribute('aria-label') || "").toLowerCase();
    const isDateVal = /^\d{1,2}[\/\.]\d{1,2}[\/\.]\d{2,4}$/.test(val);
    const isDateAttr = name.includes('date') || name.includes('chargement') || name.includes('livraison') || name.includes('loading') || name.includes('delivery');
    return isDateVal || isDateAttr || input.classList.contains('datepicker') || input.classList.contains('tc-datepicker') || input.type === 'date';
  });

  log("Champs de date détectés : " + dateInputs.length, "info");

  // Dans TIMOCOM :
  // 1ère paire : Début chargement / Fin chargement -> On cible la Fin de chargement (2ème champ)
  // 2ème paire : Début livraison / Fin livraison -> On cible la Fin de livraison (4ème champ)
  let targetInputs = [];
  if (dateInputs.length >= 4) {
    targetInputs = [dateInputs[1], dateInputs[3]]; // Les dates de fin respectives
  } else if (dateInputs.length === 2) {
    targetInputs = [dateInputs[0], dateInputs[1]]; // Si seulement 2 dates sont présentes
  } else if (dateInputs.length > 0) {
    targetInputs = dateInputs;
  }

  if (targetInputs.length === 0) {
    log("Avertissement : Aucun champ de date identifiable dans le volet.", "warning");
    return;
  }

  for (let idx = 0; idx < targetInputs.length; idx++) {
    const inputEl = targetInputs[idx];
    const labelName = idx === 0 ? "Fin de chargement" : "Fin de déchargement";
    log("Ajustement de la date : " + labelName + "...", "click");
    await incrementSingleDateField(inputEl, labelName);
    await delay(700);
  }
}

// Injecteur de valeur natif compatible Angular/React/Vue
function setNativeInputValue(element, val) {
  if (!element) return;
  try {
    element.focus();
    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
    if (nativeSetter && nativeSetter.set) {
      nativeSetter.set.call(element, val);
    } else {
      element.value = val;
    }
  } catch (e) {
    element.value = val;
  }
  ['keydown', 'keyup', 'input', 'change', 'blur'].forEach(evtName => {
    try {
      element.dispatchEvent(new Event(evtName, { bubbles: true, cancelable: true }));
    } catch (err) {}
  });
}

async function incrementSingleDateField(inputEl, labelName) {
  if (!inputEl) return;

  const originalVal = (inputEl.value || "").trim();
  log("Date actuelle (" + labelName + ") : " + (originalVal || "non lue"), "info");

  // Déterminer le séparateur (/ ou .)
  const sep = originalVal.includes('.') ? '.' : '/';

  // Parser le jour, mois, année
  let day = 0, month = 0, year = 0;
  const match = originalVal.match(/^(\d{1,2})[\/\.](\d{1,2})[\/\.](\d{4})$/);
  if (match) {
    day = parseInt(match[1], 10);
    month = parseInt(match[2], 10) - 1; // 0-indexed
    year = parseInt(match[3], 10);
  }

  let currentDate = new Date();
  if (year > 2000 && month >= 0 && day > 0) {
    currentDate = new Date(year, month, day);
  }

  // Cliquer sur l'input pour déployer le calendrier s'il existe
  try {
    inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    await delay(200);
    safeClick(inputEl);
    inputEl.focus();
    await delay(500);
  } catch (e) {}

  // Chercher le popover du calendrier dans le DOM
  const calendarPopup = document.querySelector('.datepicker, .bs-datepicker, .cdk-overlay-container, [role="dialog"], .tc-calendar, .p-datepicker, .flatpickr-calendar');

  if (isNaN(currentDate.getTime())) {
    currentDate = new Date();
  }

  // RÈGLE DE DATE : Jour +1, MAIS si c'est un Vendredi (getDay() === 5), passer au LUNDI suivant (+3 jours) !
  const dayOfWeek = currentDate.getDay(); // 0: Dimanche, 1: Lundi, ..., 5: Vendredi, 6: Samedi
  let daysToAdd = 1;
  if (dayOfWeek === 5) { // Vendredi -> Lundi
    daysToAdd = 3;
    log("▶ Vendredi (" + currentDate.toLocaleDateString() + ") ! Passage au LUNDI suivant (+3 jours).", "info");
  } else if (dayOfWeek === 6) { // Samedi -> Lundi
    daysToAdd = 2;
    log("▶ Samedi (" + currentDate.toLocaleDateString() + ") ! Passage au LUNDI suivant (+2 jours).", "info");
  } else { // Lundi à Jeudi & Dimanche
    daysToAdd = 1;
    log("▶ Jour ouvré (" + currentDate.toLocaleDateString() + "). Incrémentation +1 jour.", "info");
  }

  const nextDate = new Date(currentDate);
  nextDate.setDate(currentDate.getDate() + daysToAdd);

  const nextDay = nextDate.getDate();
  const nextMonth = nextDate.getMonth();
  const nextYear = nextDate.getFullYear();

  const pad = (n) => n < 10 ? '0' + n : '' + n;
  const newDateStr = pad(nextDay) + sep + pad(nextMonth + 1) + sep + nextYear;

  log("Nouvelle date pour " + labelName + " : " + newDateStr, "success");

  // 1. Appliquer la valeur directement dans l'input avec la méthode compatible Angular/React
  setNativeInputValue(inputEl, newDateStr);

  // 2. Tenter aussi le clic dans le calendrier virtuel si ouvert
  if (calendarPopup) {
    if (nextMonth !== currentDate.getMonth()) {
      const nextMonthBtn = calendarPopup.querySelector('.next, [aria-label*="Next"], [title*="Suivant"], button.next, .bs-datepicker-head button:last-child');
      if (nextMonthBtn) {
        safeClick(nextMonthBtn);
        await delay(400);
      }
    }

    const cells = Array.from(calendarPopup.querySelectorAll('td, span, button, div.day, [role="gridcell"], .bs-datepicker-body td'));
    const targetCell = cells.find(cell => {
      const text = (cell.textContent || "").trim();
      const isDisabled = cell.classList.contains('disabled') || cell.classList.contains('is-other-month') || cell.classList.contains('muted') || cell.getAttribute('aria-disabled') === 'true';
      return text === String(nextDay) && !isDisabled;
    });

    if (targetCell) {
      log("Clic sur le jour " + nextDay + " dans le calendrier...", "click");
      safeClick(targetCell);
      await delay(400);
    }
  }

  // Refermer tout popover de calendrier resté ouvert
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await delay(200);
}

// Fonction principale de gestion des cycles continus
async function startAutomation() {
  stopAutomation(); // Stopper proprement toute exécution précédente
  activeRunId++;
  const runId = activeRunId;
  isRunning = true;
  currentCycleIndex = 0;

  // Vérifier que cet onglet contient bien un tableau d'offres (évite de tourner sur l'onglet messagerie)
  const initialRows = Array.from(document.querySelectorAll(config.rowSelector)).filter(r => {
    const t = (r.innerText || "").trim();
    return t.length > 0 && !r.querySelector('th') && !t.includes('Ville de chargement');
  });
  if (initialRows.length === 0) {
    log("Aucune offre de fret détectée sur cet onglet. Vérifiez que vous êtes bien sur la page des offres (et non la messagerie).", "warning");
  }

  log("Démarrage de l'actualisateur TIMOCOM v1.2.5 (Bouclier Anti-Doublons ACTIF)...", "success");
  
  while (isRunning && runId === activeRunId) {
    currentCycleIndex++;
    // Nouveau cycle : réinitialiser la mémoire de cooldown court terme pour traiter toutes les lignes depuis le début
    routeCooldownMap.clear();

    if (config.continuousLoop) {
      log("▶▶▶ DÉBUT DU CYCLE N°" + currentCycleIndex + " (Reprise depuis la première ligne) ◀◀◀", "info");
    } else {
      log("=== Début du cycle d'actualisation unique ===", "info");
    }

    if (document.hidden) {
      log("ℹ️ Onglet actuellement en arrière-plan : le mode tolérant aux ralentissements navigateur est actif.", "info");
    }
    
    // Remonter en haut du vrai conteneur du tableau avant d'entamer le cycle
    try {
      window.scrollTo({ top: 0, behavior: 'auto' });
      const firstRow = getValidOfferRows()[0];
      const realScroller = getScrollParent(firstRow);
      if (realScroller) realScroller.scrollTop = 0;
      const scrollContainers = Array.from(document.querySelectorAll('.tc-grid-viewport, .ag-body-viewport, .cdk-virtual-scroll-viewport, .table-responsive, .tc-table-container, .scrollable-container'));
      scrollContainers.forEach(el => { el.scrollTop = 0; });
    } catch (e) {}
    await delay(900);

    if (!isRunning || runId !== activeRunId) break;

    // Exécuter le traitement de toutes les offres de la liste
    await runSingleCycle(runId);

    if (!isRunning || runId !== activeRunId) break;

    // Si le mode boucle / cycle continu est désactivé, on termine après 1 cycle
    if (!config.continuousLoop) {
      log("Cycle unique terminé. Fin de l'automatisation.", "success");
      break;
    }

    // Si le mode cycle continu est activé : pause avant de reprendre automatiquement au début !
    const pauseSec = Math.max(3, (config.pauseBetweenCyclesSeconds !== undefined ? config.pauseBetweenCyclesSeconds : 15));
    log("=== Fin du cycle N°" + currentCycleIndex + " ! Toutes les offres ont été traitées. ===", "success");
    log("🔄 Reprise automatique à la 1ère ligne dans " + pauseSec + "s (Cycle N°" + (currentCycleIndex + 1) + ")...", "wait");
    
    chrome.storage.local.set({ 
      lastSuccessTime: new Date().toLocaleTimeString(),
      currentCycle: currentCycleIndex
    });

    // Pause avec vérification régulière de l'état isRunning (toutes les 500ms)
    let elapsed = 0;
    while (elapsed < pauseSec * 1000 && isRunning && runId === activeRunId) {
      await delay(500);
      elapsed += 500;
    }

    if (!isRunning || runId !== activeRunId) break;
    log("🔄 Reprise du cycle : Recommencement depuis la première ligne...", "info");
  }

  if (runId === activeRunId) {
    isRunning = false;
    chrome.storage.local.set({ 
      isRunning: false, 
      lastSuccessTime: new Date().toLocaleTimeString() 
    }, () => {
      log("L'automatisation TIMOCOM est arrêtée.", "warning");
    });
  }
}

function stopAutomation() {
  isRunning = false;
  activeRunId++;
  if (currentIntervalId) {
    clearInterval(currentIntervalId);
    currentIntervalId = null;
  }
  if (currentTimeoutId) {
    clearTimeout(currentTimeoutId);
    currentTimeoutId = null;
  }
  if (currentDelayResolver) {
    const resolve = currentDelayResolver;
    currentDelayResolver = null;
    resolve();
  }
}

// Génère une empreinte de trajet immuable : ignore les dates, heures, +1/+3 et les badges externes (DOUBLON x2, noms de contacts...)
function getRouteFingerprint(row) {
  const cells = Array.from(row.querySelectorAll('td, [role="gridcell"], [role="cell"], .tc-table-cell, div.col, [class*="table-cell"]'));
  let content = "";
  if (cells.length >= 6) {
    // Exclure la dernière colonne (Contact / Badges injectés par d'autres extensions) pour garder uniquement le trajet & véhicule
    content = cells.slice(0, -1).map(c => (c.innerText || c.textContent || "").trim()).filter(t => t.length > 0).join(' | ');
  } else if (cells.length > 3) {
    content = cells.map(c => (c.innerText || c.textContent || "").trim()).filter(t => t.length > 0).join(' | ');
  } else {
    content = (row.innerText || row.textContent || "").trim();
  }
  
  let cleaned = content.replace(/\\s+/g, ' ');
  // Enlever les badges éventuels d'extensions tierces
  cleaned = cleaned.replace(/DOUBLON\\s*[×x]?\\s*\\d*/gi, ' ');
  // Enlever les dates (ex: 10/12, 15/12/2026, 10.12) même accolées à un texte (ex: lienz11/12) et modificateurs (+1, +3, +5)
  cleaned = cleaned.replace(/(^|[^0-9])\\d{1,2}[\\/\\.]\\d{1,2}([\\/\\.]\\d{2,4})?(?=[^0-9]|$)/g, '$1 ');
  cleaned = cleaned.replace(/\\+\\d+(?=[^0-9]|$)/g, ' ');
  // Enlever les heures (ex: 11:24, 11h24, 14:02:11)
  cleaned = cleaned.replace(/(^|[^0-9])\\d{1,2}[:h]\\d{2}(:\\d{2})?(?=[^0-9]|$)/gi, '$1 ');
  cleaned = cleaned.replace(/\\b(aujourd'hui|hier|demain|today|yesterday|tomorrow|now|maintenant|just\\s+now|à l'instant)\\b/gi, ' ');
  
  return cleaned.trim().replace(/\\s+/g, ' ').toLowerCase();
}

// Extrait un identifiant unique robuste ou génère l'empreinte de trajet
function getRowUniqueKey(row) {
  // 1. Attributs explicites (hors simples index 0, 1, 2)
  if (row.dataset) {
    const dataId = row.dataset.id || row.dataset.offerId || row.dataset.rowId || row.dataset.key;
    if (dataId && String(dataId).length >= 4) return "data_" + dataId;
  }
  const attrRowId = row.getAttribute ? row.getAttribute('row-id') : null;
  if (attrRowId && String(attrRowId).length >= 4) {
    return "attr_" + attrRowId;
  }
  if (row.id && row.id.length > 3) {
    return "rowid_" + row.id;
  }
  
  // 2. Chercher un vrai numéro d'offre précédé explicitement d'un mot-clé (N°, No., Ref, ID, Offre)
  const text = row.textContent || "";
  const refMatch = text.match(/(?:N°|No|ID|Ref|Reference|Offre|Fret|Freight)\\s*[:.#]?\\s*(\\d{4,12})/i);
  if (refMatch) {
    return "ref_" + refMatch[1];
  }

  // 3. Empreinte de trajet nettoyée et immunisée contre les badges/dates
  return "sig_" + getRouteFingerprint(row);
}

// Recherche un bouton de pagination "Page suivante" ou "Charger plus" dans la page
function findNextPageButton() {
  const candidates = Array.from(document.querySelectorAll("button, a, [role='button'], .pagination-next, [data-testid*='next'], .tc-pagination-next"));
  return candidates.find(btn => {
    if (btn.disabled || btn.classList.contains('disabled') || btn.getAttribute('aria-disabled') === 'true') {
      return false;
    }
    const text = (btn.textContent || "").trim().toLowerCase();
    const title = (btn.getAttribute('title') || "").toLowerCase();
    const label = (btn.getAttribute('aria-label') || "").toLowerCase();
    const className = (btn.getAttribute('class') || "").toLowerCase();
    const icon = btn.querySelector('i, svg');
    const iconClass = icon ? (icon.getAttribute('class') || "").toLowerCase() : "";

    const isNextText = text === '>' || text === '»' || text.includes('suivant') || text.includes('next') || text.includes('charger la suite') || text.includes("plus d'offres") || text.includes('load more');
    const isNextAttr = title.includes('suivant') || title.includes('next') || label.includes('suivant') || label.includes('next') || label.includes('page suivante');
    const isNextClass = className.includes('next') || iconClass.includes('chevron-right') || iconClass.includes('angle-right') || iconClass.includes('arrow-right');

    return isNextText || isNextAttr || isNextClass;
  });
}

// Vérifie si un élément peut réellement défiler verticalement
function isVerticallyScrollable(el) {
  if (!el || el.nodeType !== 1) return false;
  try {
    if (el.scrollHeight <= el.clientHeight + 40) return false;
    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    return overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';
  } catch (e) {
    return false;
  }
}

// Trouve le VRAI conteneur défilable du tableau (sans jamais se tromper avec un wrapper [role='grid'] non défilable)
function getScrollParent(node) {
  if (node && node !== document && node !== window) {
    let parent = node.parentNode;
    while (parent && parent.nodeType === 1 && parent !== document.body && parent !== document.documentElement) {
      if (isVerticallyScrollable(parent)) {
        return parent;
      }
      parent = parent.parentNode;
    }
  }

  // Recherche de secours parmi les viewports/listes défilables visibles de la moitié gauche (tableau d'offres)
  const vw = window.innerWidth || 1280;
  const candidates = Array.from(document.querySelectorAll('.tc-grid-viewport, .ag-body-viewport, .cdk-virtual-scroll-viewport, .tc-table-container, .scrollable-container, .table-responsive, [class*="scroll"], [class*="viewport"]'));
  const best = candidates
    .filter(el => {
      if (!isVerticallyScrollable(el)) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 250 && rect.height > 150 && rect.left < vw * 0.65;
    })
    .sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight))[0];

  return best || null;
}

// Récupère toutes les lignes d'offres valides actuellement montées dans le DOM
function getValidOfferRows() {
  let rows = Array.from(document.querySelectorAll(config.rowSelector));
  let validRows = rows.filter(row => {
    const text = row.innerText || "";
    const isHeader = row.querySelector('th') || text.includes('Ville de chargement') || text.includes('Ville de livraison');
    return !isHeader && text.trim().length > 0;
  });

  if (validRows.length === 0) {
    validRows = Array.from(document.querySelectorAll("tbody tr, .grid-row, [role='row']")).filter(row => {
      const text = row.innerText || "";
      return !text.includes('Ville de chargement') && text.trim().length > 0;
    });
  }
  return validRows;
}

// Re-localise une ligne si Angular/TIMOCOM a rafraîchi le tableau et détaché la référence précédente
function refreshRowReference(currentRow, targetSignature, targetRouteFingerprint) {
  if (currentRow && currentRow.isConnected) return currentRow;
  const liveRows = getValidOfferRows();
  let match = liveRows.find(r => getRowUniqueKey(r) === targetSignature);
  if (!match && targetRouteFingerprint) {
    match = liveRows.find(r => getRouteFingerprint(r) === targetRouteFingerprint);
  }
  return match || null;
}

// Recherche le bouton de validation visible dans le volet ouvert
function findVisiblePublishButton(targetLabels, targetSignature) {
  const buttons = Array.from(document.querySelectorAll("button, [role='button'], input[type='button'], input[type='submit']"));
  return buttons.find(btn => {
    if (!isElementVisible(btn)) return false;
    if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') return false;
    if (btn.getAttribute('data-tc-last-row') === targetSignature) return false;
    const text = (btn.textContent || btn.value || "").trim().toLowerCase();
    return targetLabels.some(lbl => text.includes(lbl));
  });
}

// Identifie le panneau latéral droit complet (contenant à la fois le formulaire et sa barre bleue avec la croix ×)
function findOuterSidePanel(anchorEl) {
  if (!anchorEl || !anchorEl.isConnected) return null;
  let best = null;
  let cur = anchorEl.parentElement;
  const vw = window.innerWidth || 1280;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    try {
      const rect = cur.getBoundingClientRect();
      if (rect.width >= 260 && rect.width <= vw * 0.72 && rect.left >= vw * 0.25 && rect.height >= 250) {
        best = cur;
      }
    } catch (e) {}
    cur = cur.parentElement;
  }
  return best || (anchorEl.closest ? anchorEl.closest('#timocom-side-panel, [role="dialog"], [class*="side-panel"], [class*="drawer"], [class*="sidebar"], [class*="detail"]') : null);
}

// Trouve le bouton de fermeture (×) en haut à droite du panneau latéral (sans jamais toucher aux filtres de recherche à gauche)
function findPanelCloseButton(panelEl) {
  const vw = window.innerWidth || 1280;
  const panelRect = panelEl && panelEl.isConnected ? panelEl.getBoundingClientRect() : null;
  const scope = panelEl && panelEl.isConnected ? panelEl : document;

  const isExcludedAction = (el) => {
    const meta = (
      (el.getAttribute('title') || '') + ' ' +
      (el.getAttribute('aria-label') || '') + ' ' +
      (el.getAttribute('class') || '')
    ).toLowerCase();
    return /modifier|edit|pencil|dupliq|copy|clone|supprim|delete|trash|imprim|print/.test(meta);
  };

  const candidates = Array.from(scope.querySelectorAll("button, [role='button'], a, span, i, svg"));
  // 1. Priorité aux boutons explicites close/fermer/× situés dans le quart supérieur droit du panneau
  let closeBtn = candidates.find(el => {
    if (!isElementVisible(el) || isExcludedAction(el)) return false;
    const rect = el.getBoundingClientRect();
    if (rect.left < vw * 0.45 || rect.top > 260) return false;
    if (panelRect && (rect.top > panelRect.top + 90 || rect.right < panelRect.right - 120)) return false;

    const title = (el.getAttribute('title') || "").toLowerCase();
    const label = (el.getAttribute('aria-label') || "").toLowerCase();
    const cls = (el.getAttribute('class') || "").toLowerCase();
    const txt = (el.textContent || "").trim();

    return title.includes('fermer') || title.includes('close') ||
           label.includes('fermer') || label.includes('close') ||
           cls.includes('close') || cls.includes('times') || cls.includes('xmark') ||
           txt === '×' || txt === '✕' || txt === '✖' || txt === 'X' || txt === 'x';
  });

  // 2. Sinon, chercher tout petit bouton icône tout en haut à droite de l'en-tête du panneau
  if (!closeBtn && panelRect) {
    closeBtn = candidates.find(el => {
      if (!isElementVisible(el) || isExcludedAction(el)) return false;
      const tag = el.tagName ? el.tagName.toLowerCase() : '';
      if (tag !== 'button' && el.getAttribute('role') !== 'button' && tag !== 'a') return false;
      const rect = el.getBoundingClientRect();
      return rect.width <= 56 && rect.height <= 56 &&
             rect.top <= panelRect.top + 60 &&
             rect.right >= panelRect.right - 60 &&
             rect.left >= vw * 0.5;
    });
  }

  return closeBtn ? (closeBtn.closest ? (closeBtn.closest("button, a, [role='button']") || closeBtn) : closeBtn) : null;
}

// Simule le survol et clique sur le bouton Crayon de la ligne donnée dès qu'il apparaît
async function hoverAndClickPencil(row, targetSignature, targetRouteFingerprint, runId) {
  let liveRow = refreshRowReference(row, targetSignature, targetRouteFingerprint);
  if (!liveRow) return { clicked: false, row: null };

  try {
    liveRow.scrollIntoView({ behavior: 'auto', block: 'center' });
  } catch (e) {}
  await delay(200);
  if (!isRunning || runId !== activeRunId) return { clicked: false, row: liveRow };

  liveRow = refreshRowReference(liveRow, targetSignature, targetRouteFingerprint);
  if (!liveRow) return { clicked: false, row: null };

  log("Simulation du survol sur la ligne...", "info");
  const findPencilOnRow = (r) => {
    let btn = r.querySelector(config.pencilSelector);
    if (!btn) {
      btn = Array.from(r.querySelectorAll("button, a, [role='button'], svg, i")).find(el => {
        const title = (el.getAttribute('title') || "").toLowerCase();
        const label = (el.getAttribute('aria-label') || "").toLowerCase();
        const text = (el.innerText || "").toLowerCase();
        const className = (el.getAttribute('class') || "").toLowerCase();
        return title.includes('modifier') ||
               title.includes('edit') ||
               label.includes('modifier') ||
               label.includes('edit') ||
               text.includes('modifier') ||
               className.includes('pencil') ||
               className.includes('edit');
      });
    }
    return btn;
  };

  let editBtn = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    liveRow = refreshRowReference(liveRow, targetSignature, targetRouteFingerprint);
    if (!liveRow || !isRunning || runId !== activeRunId) break;
    try {
      ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'mousemove'].forEach(evtName => {
        liveRow.dispatchEvent(new MouseEvent(evtName, { bubbles: evtName !== 'mouseenter' && evtName !== 'pointerenter', cancelable: true, view: window }));
      });
    } catch (e) {}
    editBtn = findPencilOnRow(liveRow);
    if (editBtn && isElementVisible(editBtn)) break;
    await delay(140);
  }

  if (!isRunning || runId !== activeRunId) return { clicked: false, row: liveRow };
  if (!liveRow) return { clicked: false, row: null };

  if (editBtn) {
    const clickablePencil = editBtn.closest ? (editBtn.closest("button, a, [role='button']") || editBtn) : editBtn;
    log("Bouton Crayon trouvé. Clic...", "click");
    const didClick = singleClick(clickablePencil);
    if (!didClick) {
      singleClick(liveRow);
    }
    return { clicked: didClick, row: liveRow };
  } else {
    log("Bouton 'Modifier' introuvable. Clic direct sur la ligne...", "warning");
    const didClick = singleClick(liveRow);
    return { clicked: didClick, row: liveRow };
  }
}

// Fonction pour exécuter un cycle complet sur toutes les offres de la page
async function runSingleCycle(runId) {
  // Set pour stocker les signatures/clés uniques déjà traitées lors de ce cycle
  const processedSignatures = new Set();
  let completedCount = 0;
  let consecutiveFailures = 0;
  const maxConsecutiveFailures = 15; // Arrêt de sécurité s'il y a trop d'échecs d'affilée

  while (isRunning && runId === activeRunId) {
    // 1. Recherche intelligente de la prochaine offre à traiter, avec défilement incrémentiel si nécessaire
    let targetRow = null;
    let targetSignature = "";
    let targetRouteFingerprint = "";
    let scrollAttempts = 0;
    const maxScrollAttempts = 250; // Augmenté pour traiter plusieurs centaines d'offres
    let consecutiveBottomHits = 0;
    const maxConsecutiveBottomHits = 8; // Tentatives en bas de liste avant validation finale ou passage à la page suivante

    while (isRunning && runId === activeRunId && !targetRow && scrollAttempts < maxScrollAttempts) {
      // Purger les cooldowns courts expirés (> 25s) pour ne bloquer que les doubles traitements rapprochés
      const now = Date.now();
      const cooldownLimitMs = (config.routeCooldownSeconds || 25) * 1000;
      for (const [routeKey, ts] of routeCooldownMap.entries()) {
        if (now - ts > cooldownLimitMs) {
          routeCooldownMap.delete(routeKey);
        }
      }

      // Recibler toutes les lignes de la page à chaque étape car le DOM se met à jour
      const validRows = getValidOfferRows();
      const visibleKeysBefore = validRows.map(r => getRowUniqueKey(r)).join('||');

      if (validRows.length > 0) {
        // Chercher la première offre visible non encore traitée lors de ce cycle et non bloquée par le bouclier
        for (const row of validRows) {
          const key = getRowUniqueKey(row);
          const routeFp = getRouteFingerprint(row);
          const alreadyInCycle = processedSignatures.has(key);
          const inCooldown = config.antiDuplicateShield && routeFp && routeCooldownMap.has(routeFp) && (now - routeCooldownMap.get(routeFp) < cooldownLimitMs);

          if (!alreadyInCycle && !inCooldown) {
            targetRow = row;
            targetSignature = key;
            targetRouteFingerprint = routeFp;
            break;
          }
        }
      }

      // Si on a trouvé une offre non traitée actuellement visible, on s'arrête de défiler et on la traite
      if (targetRow) {
        break;
      }

      // Sinon, si on a traité toutes les offres actuellement visibles, on fait défiler vers le bas
      log("Défilement vers la suite de la liste (étape " + (scrollAttempts + 1) + ")...", "info");
      
      const lastRow = validRows[validRows.length - 1];
      const scrollContainer = getScrollParent(lastRow || document.querySelector(config.rowSelector));
      
      let didScrollDown = false;
      let isAtBottom = false;

      if (scrollContainer) {
        const beforeScrollTop = scrollContainer.scrollTop;
        const scrollAmount = Math.max(220, Math.min(450, Math.floor(scrollContainer.clientHeight * 0.6) || 300));
        scrollContainer.scrollTop += scrollAmount;
        scrollContainer.dispatchEvent(new Event('scroll', { bubbles: true }));
        const afterScrollTop = scrollContainer.scrollTop;

        if (afterScrollTop - beforeScrollTop >= 3) {
          didScrollDown = true;
        }
        
        // Vraie détection de fin de conteneur uniquement si scrollHeight > clientHeight + 40
        if (scrollContainer.scrollTop + scrollContainer.clientHeight >= scrollContainer.scrollHeight - 12) {
          isAtBottom = true;
        }
      }

      // Si le conteneur n'a pas pu bouger (ex: grille virtuelle pilotée par molette), envoyer des événements molette/clavier sur la zone du tableau
      if (!didScrollDown) {
        const beforeWindowY = window.scrollY;
        const docCanScroll = document.documentElement.scrollHeight > window.innerHeight + 40;
        if (!scrollContainer && docCanScroll) {
          window.scrollBy(0, Math.max(250, Math.floor(window.innerHeight * 0.5) || 300));
          window.dispatchEvent(new Event('scroll', { bubbles: true }));
          if (window.scrollY - beforeWindowY >= 3) {
            didScrollDown = true;
          }
          if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 15) {
            isAtBottom = true;
          }
        }
        try {
          const targetForWheel = scrollContainer || (lastRow ? lastRow.parentElement : null) || lastRow || document.body;
          targetForWheel.dispatchEvent(new WheelEvent('wheel', { deltaY: 360, bubbles: true, cancelable: true }));
        } catch (e) {}
      }

      scrollAttempts++;
      await delay(550);

      // Vérifier après le défilement si de nouvelles lignes sont apparues dans le DOM
      const rowsAfterScroll = getValidOfferRows();
      const visibleKeysAfter = rowsAfterScroll.map(r => getRowUniqueKey(r)).join('||');
      const newRowsRevealed = visibleKeysAfter !== visibleKeysBefore && rowsAfterScroll.length > 0;

      if (newRowsRevealed) {
        consecutiveBottomHits = 0;
        continue;
      }

      if (!didScrollDown || isAtBottom) {
        consecutiveBottomHits++;
        log("Fin de page ou aucune nouvelle ligne (" + consecutiveBottomHits + "/5). Vérification de la suite...", "wait");
        await delay(700);

        if (consecutiveBottomHits >= 5) {
          // Vérifier si un bouton de pagination "Page suivante" ou "Charger plus" existe
          const nextPageBtn = findNextPageButton();
          if (nextPageBtn) {
            log("Bouton 'Page suivante' / 'Charger plus' détecté. Chargement de la page suivante...", "click");
            try {
              safeClick(nextPageBtn);
              await delay(2200);
              consecutiveBottomHits = 0;
              scrollAttempts = 0;
              try {
                if (scrollContainer) scrollContainer.scrollTop = 0;
                window.scrollTo(0, 0);
              } catch (e) {}
              continue;
            } catch (clickErr) {
              log("Erreur lors du clic sur le bouton de pagination: " + clickErr.message, "error");
            }
          }

          log("Toutes les offres de toutes les pages disponibles ont été analysées.", "success");
          break;
        }
      } else {
        consecutiveBottomHits = 0;
      }
    }

    if (!isRunning || runId !== activeRunId) break;

    // Si on n'a trouvé aucune offre supplémentaire à traiter, c'est que toute la liste est terminée !
    if (!targetRow) {
      log("Toutes les offres de la liste (" + processedSignatures.size + ") ont été traitées avec succès lors de ce cycle !", "success");
      break;
    }

    completedCount++;
    log("[Offre " + completedCount + "] Traitement : " + (targetRouteFingerprint || targetSignature).slice(0, 50) + "...", "info");
    
    let successInThisStep = false;
    let hasClickedPublishInStep = false;
    
    try {
      const targetLabels = config.actionType === 'save'
        ? ["enregistrer les modifications", "enregistrer", "sauvegarder"]
        : [config.publishButtonText.toLowerCase(), "nouvelle publication", "publier à nouveau"];

      // Phase 1 : survol + clic sur le crayon
      const pencilResult = await hoverAndClickPencil(targetRow, targetSignature, targetRouteFingerprint, runId);
      if (pencilResult.row) targetRow = pencilResult.row;
      if (!isRunning || runId !== activeRunId) break;

      // Attente de l'ouverture du volet (jusqu'à 4.5s, puis 1 relance sûre du crayon si le tableau venait de se rafraîchir)
      log("Attente de l'ouverture du volet...", "wait");
      let publishBtn = null;
      const pollIntervalMs = 450;
      let elapsedMs = 0;
      let retriedPencil = false;
      const maxWaitMs = 10500;
      
      while (elapsedMs < maxWaitMs && isRunning && runId === activeRunId) {
        publishBtn = findVisiblePublishButton(targetLabels, targetSignature);
        if (publishBtn) break;

        if (!retriedPencil && elapsedMs >= 4000) {
          retriedPencil = true;
          log("Volet non ouvert (tableau en cours de mise à jour ?). Nouvel essai sur le crayon...", "info");
          const retryResult = await hoverAndClickPencil(targetRow, targetSignature, targetRouteFingerprint, runId);
          if (retryResult.row) targetRow = retryResult.row;
        }

        await delay(pollIntervalMs);
        elapsedMs += pollIntervalMs;
      }

      if (!isRunning || runId !== activeRunId) break;

      if (publishBtn) {
        const btnLabel = (publishBtn.textContent || publishBtn.value || "").trim();

        // Si l'option autoIncrementDates est activée, ajuster d'abord les dates de fin
        if (config.autoIncrementDates) {
          try {
            await adjustEndDatesInForm();
          } catch (dateErr) {
            log("Note sur l'ajustement des dates : " + dateErr.message, "warning");
          }
        }

        if (!isRunning || runId !== activeRunId) break;

        // VÉRIFICATION STRICTE ANTI-DOUBLON : un seul clic autorisé par offre !
        if (hasClickedPublishInStep || publishBtn.getAttribute('data-tc-last-row') === targetSignature || publishBtn.disabled) {
          log("🛡️ [Anti-doublon] Bouton déjà soumis pour cette offre, clic ignoré.", "warning");
        } else {
          log("🛡️ [Anti-doublon] Clic UNIQUE sur '" + btnLabel + "'...", "click");
          try {
            publishBtn.scrollIntoView({ behavior: 'auto', block: 'center' });
          } catch (e) {}
          await delay(150);
          if (!isRunning || runId !== activeRunId) break;

          // Verrouiller uniquement pour cette offre/étape et exécuter UN SEUL clic
          hasClickedPublishInStep = true;
          publishBtn.setAttribute('data-tc-last-row', targetSignature);
          singleClick(publishBtn);

          // Mémoriser immédiatement dans le cooldown pour bloquer toute reprise pendant 10 min
          if (targetRouteFingerprint) {
            routeCooldownMap.set(targetRouteFingerprint, Date.now());
          }
          processedSignatures.add(targetSignature);

          // On attend UNIQUEMENT que le bouton disparaisse et que les lignes du tableau soient affichées (Image 2), sans jamais re-cliquer
          let panelWait = 0;
          let sawEmptyTable = false;
          let readyForNextRow = false;
          const pollStepMs = 150;

          while (panelWait < 6000 && isRunning && runId === activeRunId) {
            await delay(pollStepMs);
            panelWait += pollStepMs;

            // Gérer un éventuel popup de confirmation
            const confirmModalBtn = Array.from(document.querySelectorAll('.modal button, [role="dialog"] button, .cdk-overlay-container button, .tc-modal button')).find(b => {
              const txt = (b.textContent || "").trim().toLowerCase();
              return (txt === 'confirmer' || txt === 'oui' || txt === 'valider' || txt === 'remplacer') &&
                isElementVisible(b) &&
                !b.disabled &&
                b.getAttribute('data-tc-confirmed-row') !== targetSignature;
            });
            if (confirmModalBtn) {
              log("Confirmation détectée : validation...", "click");
              confirmModalBtn.setAttribute('data-tc-confirmed-row', targetSignature);
              singleClick(confirmModalBtn);
              await delay(500);
              panelWait += 500;
            }

            const btnStillOpen = document.contains(publishBtn) && isElementVisible(publishBtn);
            const hasRows = getValidOfferRows().length > 0;

            if (!hasRows) {
              sawEmptyTable = true;
            }

            // Dès que le bouton a disparu ET que les lignes du tableau sont présentes (Image 2), on continue immédiatement !
            if (sawEmptyTable && !btnStillOpen && hasRows) {
              readyForNextRow = true;
              break;
            }

            // Si le tableau ne s'est pas vidé (ex: mise à jour rapide), on attend juste 550ms après le clic puis on continue dès que le bouton est parti
            if (!sawEmptyTable && panelWait >= 550 && !btnStillOpen && hasRows) {
              readyForNextRow = true;
              break;
            }
          }

          if (readyForNextRow) {
            log("✅ Offre validée (tableau prêt), ligne suivante...", "success");
          } else {
            log("⏳ Tableau lent (arrière-plan), passage à la suite sans re-cliquer.", "info");
          }

          // Aucun clic sur (X) nécessaire : le survol de la ligne suivante réaffiche directement son crayon !
          successInThisStep = true;
          consecutiveBottomHits = 0;
        }
      } else {
        log("Bouton '" + config.publishButtonText + "' introuvable dans le volet !", "error");
      }
    } catch (rowError) {
      log("Erreur lors de l'exécution sur l'offre : " + rowError.message, "error");
    }

    // FERMETURE DU VOLET UNIQUEMENT EN CAS D'ÉCHEC (pour ne pas laisser un formulaire bloqué ouvert)
    try {
      if (!successInThisStep) {
        const panelStillOpen = Array.from(document.querySelectorAll('#timocom-side-panel, [class*="side-panel"], [class*="drawer"], [class*="sidebar"], [class*="flyout"], [role="dialog"], .tc-drawer')).find(p => isElementVisible(p));
        const closeBtn = findPanelCloseButton(panelStillOpen || null);
        if (closeBtn) {
          log("Fermeture de secours du volet (×)...", "info");
          singleClick(closeBtn);
          await delay(400);
        }
      }
    } catch (closeError) {}

    // Nettoyage visuel de la ligne
    try {
      if (targetRow && targetRow.isConnected) {
        targetRow.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
        targetRow.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
      }
    } catch (e) {}

    // TOUJOURS MARQUER COMME TRAITÉE DANS CE CYCLE
    processedSignatures.add(targetSignature);
    if (targetRouteFingerprint) {
      routeCooldownMap.set(targetRouteFingerprint, Date.now());
    }
    
    if (successInThisStep) {
      consecutiveFailures = 0;
    } else {
      consecutiveFailures++;
      log("Avertissement sur cette ligne (" + consecutiveFailures + "/" + maxConsecutiveFailures + " consécutifs)", "warning");
      if (consecutiveFailures >= maxConsecutiveFailures) {
        log("Trop d'échecs consécutifs. Fin anticipée de ce cycle.", "error");
        break;
      }
    }

    // Courte respiration entre deux lignes (le rechargement TIMOCOM a déjà été attendu ci-dessus)
    const interRowMs = successInThisStep
      ? Math.max(250, Math.min(700, (config.actionDelaySeconds || 2.5) * 160))
      : 600;
    await delay(interRowMs);
  }
}

// Fonction utilitaire d'attente annulable proprement
function delay(ms) {
  return new Promise(resolve => {
    currentDelayResolver = resolve;
    currentTimeoutId = setTimeout(() => {
      currentTimeoutId = null;
      currentDelayResolver = null;
      resolve();
    }, ms);
  });
}

// Lancer l'initialisation au chargement
loadConfig();
`
  },
  {
    name: "popup.html",
    path: "popup.html",
    language: "html",
    description: "La page d'interface utilisateur qui apparaît lorsque l'utilisateur clique sur l'icône de l'extension. Elle affiche les statuts, le cycle en cours et fournit les réglages pour le mode cycle continu et les dates.",
    content: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      width: 330px;
      margin: 0;
      padding: 12px;
      background-color: #f8fafc;
      color: #1e293b;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 10px;
      margin-bottom: 10px;
    }
    .title {
      font-size: 15px;
      font-weight: bold;
      color: #0369a1;
      margin: 0;
    }
    .status-badge {
      font-size: 11px;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: 12px;
      text-transform: uppercase;
    }
    .status-active {
      background-color: #dcfce7;
      color: #15803d;
    }
    .status-inactive {
      background-color: #fee2e2;
      color: #b91c1c;
    }
    .btn {
      width: 100%;
      padding: 8px 12px;
      border: none;
      border-radius: 6px;
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
      display: flex;
      justify-content: center;
      align-items: center;
      transition: all 0.2s;
    }
    .btn-primary {
      background-color: #0284c7;
      color: white;
    }
    .btn-primary:hover {
      background-color: #0369a1;
    }
    .btn-danger {
      background-color: #ef4444;
      color: white;
    }
    .btn-danger:hover {
      background-color: #dc2626;
    }
    .btn-secondary {
      background-color: #e2e8f0;
      color: #475569;
      margin-top: 6px;
    }
    .btn-secondary:hover {
      background-color: #cbd5e1;
    }
    .form-group {
      margin-bottom: 10px;
    }
    label {
      display: block;
      font-size: 12px;
      font-weight: 500;
      color: #475569;
      margin-bottom: 4px;
    }
    input {
      width: 100%;
      padding: 6px 8px;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      font-size: 12px;
      box-sizing: border-box;
      outline: none;
    }
    input:focus {
      border-color: #0284c7;
    }
    .settings-section {
      background: white;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px;
      margin-bottom: 10px;
    }
    .settings-title {
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      margin: 0 0 8px 0;
      cursor: pointer;
      display: flex;
      justify-content: space-between;
    }
    .settings-content {
      display: none;
    }
    .settings-content.visible {
      display: block;
    }
    .logs-panel {
      background-color: #0f172a;
      color: #38bdf8;
      font-family: monospace;
      font-size: 11px;
      height: 105px;
      border-radius: 6px;
      padding: 8px;
      overflow-y: auto;
      margin-top: 8px;
    }
    .log-line {
      margin-bottom: 4px;
      line-height: 1.3;
      border-bottom: 1px solid #1e293b;
      padding-bottom: 2px;
    }
    .log-time {
      color: #64748b;
      margin-right: 4px;
    }
    .log-success { color: #4ade80; }
    .log-warning { color: #facc15; }
    .log-error { color: #f87171; }
    .footer {
      text-align: center;
      font-size: 10px;
      color: #94a3b8;
      margin-top: 10px;
    }
    .info-box {
      font-size: 11px;
      background-color: #f0f9ff;
      border: 1px solid #e0f2fe;
      color: #0369a1;
      padding: 6px 8px;
      border-radius: 6px;
      margin-bottom: 8px;
      line-height: 1.4;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1 class="title">TIMOCOM Refresher</h1>
    <span id="status-badge" class="status-badge status-inactive">Inactif</span>
  </div>

  <!-- NOUVELLE OPTION : MODE CYCLE CONTINU -->
  <div class="form-group" style="background: #f0fdf4; padding: 8px 10px; border-radius: 6px; border: 1px solid #bbf7d0; margin-bottom: 8px;">
    <label for="continuous-loop" style="display: flex; align-items: center; gap: 8px; font-weight: 700; color: #166534; cursor: pointer; margin-bottom: 0;">
      <input type="checkbox" id="continuous-loop" checked style="width: auto; margin: 0; cursor: pointer; transform: scale(1.15);">
      🔄 Mode Cycle Continu (Boucle automatique)
    </label>
    <div style="font-size: 10px; color: #15803d; margin-top: 4px; line-height: 1.3;">
      Après la dernière ligne, remonte en haut et recommence automatiquement depuis la 1ère ligne.
    </div>
  </div>

  <!-- BOUCLIER ANTI-DOUBLONS STRICT -->
  <div class="form-group" style="background: #fefce8; padding: 8px 10px; border-radius: 6px; border: 1px solid #fef08a; margin-bottom: 8px;">
    <label for="anti-duplicate-shield" style="display: flex; align-items: center; gap: 8px; font-weight: 700; color: #854d0e; cursor: pointer; margin-bottom: 0;">
      <input type="checkbox" id="anti-duplicate-shield" checked style="width: auto; margin: 0; cursor: pointer; transform: scale(1.15);">
      🛡️ Bouclier Anti-Doublons (1-clic strict)
    </label>
    <div style="font-size: 10px; color: #a16207; margin-top: 4px; line-height: 1.3;">
      Empêche les doubles clics même lorsque l'onglet est ralenti en arrière-plan (verrou strict par cycle).
    </div>
  </div>

  <!-- OPTION AJUSTEMENT DES DATES -->
  <div class="form-group" style="background: #f0f9ff; padding: 8px 10px; border-radius: 6px; border: 1px solid #bae6fd; margin-bottom: 10px;">
    <label for="auto-increment-dates" style="display: flex; align-items: center; gap: 8px; font-weight: 700; color: #0369a1; cursor: pointer; margin-bottom: 0;">
      <input type="checkbox" id="auto-increment-dates" style="width: auto; margin: 0; cursor: pointer; transform: scale(1.15);">
      📅 Ajuster les dates de fin (+1 jour)
    </label>
    <div style="font-size: 10px; color: #0284c7; margin-top: 4px; line-height: 1.3;">
      Décale les dates de fin (+3 jours si vendredi) avant de valider l'offre.
    </div>
  </div>

  <div class="form-group">
    <button id="btn-toggle" class="btn btn-primary">Démarrer l'Actualisation</button>
  </div>

  <div class="settings-section">
    <div id="settings-toggle" class="settings-title">
      <span>Paramètres & Délais</span>
      <span id="settings-arrow">▼</span>
    </div>
    <div id="settings-content" class="settings-content">
      <div class="form-group" style="margin-top: 8px;">
        <label for="action-type">Type de validation :</label>
        <select id="action-type" style="width: 100%; padding: 6px 8px; border: 1px solid #cbd5e1; border-radius: 4px; font-size: 12px; background: white;">
          <option value="republish">Nouvelle publication (remonte l'offre)</option>
          <option value="save">Enregistrer les modifications (jamais de doublon)</option>
        </select>
      </div>
      <div class="form-group">
        <label for="pause-seconds">Pause entre chaque cycle (secondes) :</label>
        <input type="number" id="pause-seconds" value="15" min="3" step="5">
      </div>
      <div class="form-group">
        <label for="delay">Délai d'action / attente (secondes) :</label>
        <input type="number" id="delay" value="2.5" step="0.5" min="1">
      </div>
      <div class="form-group">
        <label for="row-selector">Sélecteur de ligne (CSS) :</label>
        <input type="text" id="row-selector" value="tr, [role='row'], .tc-table-row">
      </div>
      <div class="form-group">
        <label for="pencil-selector">Sélecteur d'icône crayon :</label>
        <input type="text" id="pencil-selector" value="button[title*='Modifier'], [aria-label*='Modifier'], .fa-pencil, .fa-edit">
      </div>
      <div class="form-group">
        <label for="btn-text">Texte du bouton publier :</label>
        <input type="text" id="btn-text" value="Nouvelle publication">
      </div>
      <button id="btn-save" class="btn btn-primary" style="padding: 5px 10px; font-size: 11px;">Enregistrer les réglages</button>
    </div>
  </div>

  <label>Journal d'activité :</label>
  <div id="logs-panel" class="logs-panel">
    <div class="log-line"><span class="log-time">--:--:--</span> Prêt à démarrer.</div>
  </div>

  <div id="last-success" style="font-size: 10px; color: #64748b; margin-top: 6px; text-align: center;">
    Dernière actualisation : Jamais
  </div>

  <div class="footer">
    TIMOCOM Auto-Refresher &copy; 2026
  </div>

  <script src="popup.js"></script>
</body>
</html>`
  },
  {
    name: "popup.js",
    path: "popup.js",
    language: "javascript",
    description: "Le script qui anime le popup de l'extension. Il gère l'enregistrement de la configuration, la transmission des commandes de démarrage/arrêt au content script, et l'affichage des logs en temps réel.",
    content: `// Interaction et contrôle de l'extension
const btnToggle = document.getElementById('btn-toggle');
const btnSave = document.getElementById('btn-save');
const statusBadge = document.getElementById('status-badge');
const logsPanel = document.getElementById('logs-panel');
const lastSuccessDiv = document.getElementById('last-success');
const settingsToggle = document.getElementById('settings-toggle');
const settingsContent = document.getElementById('settings-content');
const settingsArrow = document.getElementById('settings-arrow');

// Formulaires
const inputContinuousLoop = document.getElementById('continuous-loop');
const inputAntiDuplicate = document.getElementById('anti-duplicate-shield');
const inputAutoIncrement = document.getElementById('auto-increment-dates');
const selectActionType = document.getElementById('action-type');
const inputPauseSeconds = document.getElementById('pause-seconds');
const inputDelay = document.getElementById('delay');
const inputRowSelector = document.getElementById('row-selector');
const inputPencilSelector = document.getElementById('pencil-selector');
const inputBtnText = document.getElementById('btn-text');

let isRunning = false;

// Charger les options et l'état
function init() {
  chrome.storage.local.get([
    'isRunning', 
    'continuousLoop',
    'antiDuplicateShield',
    'actionType',
    'pauseBetweenCyclesSeconds',
    'actionDelaySeconds', 
    'autoIncrementDates',
    'rowSelector', 
    'pencilSelector', 
    'publishButtonText',
    'lastSuccessTime',
    'logs'
  ], (result) => {
    if (result.isRunning !== undefined) {
      isRunning = result.isRunning;
      updateUIStatus(isRunning);
    }
    
    if (result.continuousLoop !== undefined) inputContinuousLoop.checked = Boolean(result.continuousLoop);
    if (result.antiDuplicateShield !== undefined && inputAntiDuplicate) inputAntiDuplicate.checked = Boolean(result.antiDuplicateShield);
    if (result.actionType !== undefined && selectActionType) selectActionType.value = result.actionType;
    if (result.autoIncrementDates !== undefined) inputAutoIncrement.checked = Boolean(result.autoIncrementDates);
    if (result.pauseBetweenCyclesSeconds) inputPauseSeconds.value = result.pauseBetweenCyclesSeconds;
    if (result.actionDelaySeconds) inputDelay.value = result.actionDelaySeconds;
    if (result.rowSelector) inputRowSelector.value = result.rowSelector;
    if (result.pencilSelector) inputPencilSelector.value = result.pencilSelector;
    if (result.publishButtonText) inputBtnText.value = result.publishButtonText;
    
    if (result.lastSuccessTime) {
      lastSuccessDiv.innerText = "Dernière actualisation : " + result.lastSuccessTime;
    }

    if (result.logs && Array.isArray(result.logs)) {
      logsPanel.innerHTML = '';
      result.logs.forEach(logItem => {
        addLogLine(logItem);
      });
    }
  });

  // Écouter les logs envoyés par le content script
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "log") {
      addLogLine(message.data);
    }
  });

  // Écouter les changements d'état stockés (pour synchroniser automatiquement le popup)
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local') {
      if (changes.isRunning !== undefined) {
        updateUIStatus(changes.isRunning.newValue);
      }
      if (changes.lastSuccessTime) {
        lastSuccessDiv.innerText = "Dernière actualisation : " + changes.lastSuccessTime.newValue;
      }
      if (changes.logs && (!changes.logs.newValue || changes.logs.newValue.length === 0)) {
        logsPanel.innerHTML = '';
      }
    }
  });
}

function updateUIStatus(running) {
  isRunning = running;
  if (running) {
    statusBadge.innerText = "Actif (En cours)";
    statusBadge.className = "status-badge status-active";
    btnToggle.innerText = "Suspendre l'Actualisation";
    btnToggle.className = "btn btn-danger";
  } else {
    statusBadge.innerText = "Inactif";
    statusBadge.className = "status-badge status-inactive";
    btnToggle.innerText = "Démarrer l'Actualisation";
    btnToggle.className = "btn btn-primary";
  }
}

function addLogLine(log) {
  const line = document.createElement('div');
  line.className = 'log-line';
  
  let typeClass = '';
  if (log.type === 'success') typeClass = 'log-success';
  if (log.type === 'warning') typeClass = 'log-warning';
  if (log.type === 'error') typeClass = 'log-error';
  
  line.innerHTML = '<span class="log-time">' + log.timestamp + '</span> <span class="' + typeClass + '">' + log.message + '</span>';
  logsPanel.appendChild(line);
  logsPanel.scrollTop = logsPanel.scrollHeight;
}

// Bouton Marche / Arrêt
btnToggle.addEventListener('click', () => {
  const nextState = !isRunning;
  updateUIStatus(nextState);
  
  const storageData = { 
    isRunning: nextState,
    continuousLoop: inputContinuousLoop.checked,
    antiDuplicateShield: inputAntiDuplicate ? inputAntiDuplicate.checked : true,
    actionType: selectActionType ? selectActionType.value : "republish",
    autoIncrementDates: inputAutoIncrement.checked,
    pauseBetweenCyclesSeconds: Number(inputPauseSeconds.value) || 15
  };

  if (nextState) {
    storageData.logs = []; // Vider les logs au démarrage
    logsPanel.innerHTML = '';
  }
  
  chrome.storage.local.set(storageData, () => {
    if (nextState) {
      // Stopper d'abord tout autre onglet TIMOCOM qui tournerait en arrière-plan, puis démarrer UNIQUEMENT l'onglet actif
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0] && tabs[0].url && tabs[0].url.includes("timocom.com")) {
          const activeTabId = tabs[0].id;
          chrome.tabs.query({ url: "https://*.timocom.com/*" }, (allTabs) => {
            if (allTabs && allTabs.length > 0) {
              allTabs.forEach(t => {
                if (t.id !== activeTabId) {
                  chrome.tabs.sendMessage(t.id, { action: "stop" }).catch(() => {});
                }
              });
            }
          });
          chrome.tabs.sendMessage(activeTabId, { action: "start" }, (response) => {
            if (chrome.runtime.lastError) {
              addLogLine({
                timestamp: new Date().toLocaleTimeString(),
                type: "warning",
                message: "Veuillez rafraîchir la page TIMOCOM pour initialiser le script."
              });
            } else {
              addLogLine({
                timestamp: new Date().toLocaleTimeString(),
                type: "success",
                message: "Signal de démarrage envoyé (Bouclier anti-doublons actif) !"
              });
            }
          });
        } else {
          addLogLine({
            timestamp: new Date().toLocaleTimeString(),
            type: "warning",
            message: "Positionnez-vous sur l'onglet TIMOCOM à actualiser."
          });
        }
      });
    } else {
      // En cas d'arrêt, envoyer le signal d'arrêt à TOUS les onglets TIMOCOM
      chrome.tabs.query({ url: "https://*.timocom.com/*" }, (tabs) => {
        if (tabs && tabs.length > 0) {
          tabs.forEach(tab => {
            chrome.tabs.sendMessage(tab.id, { action: "stop" }).catch(() => {});
          });
        }
        addLogLine({
          timestamp: new Date().toLocaleTimeString(),
          type: "info",
          message: "Signal d'arrêt envoyé."
        });
      });
    }
  });
});

// Bouton Enregistrer les réglages
btnSave.addEventListener('click', () => {
  const continuousLoop = inputContinuousLoop.checked;
  const antiDuplicateShield = inputAntiDuplicate ? inputAntiDuplicate.checked : true;
  const actionType = selectActionType ? selectActionType.value : "republish";
  const autoIncrementDates = inputAutoIncrement.checked;
  const pauseBetweenCyclesSeconds = Number(inputPauseSeconds.value) || 15;
  const actionDelaySeconds = Number(inputDelay.value);
  const rowSelector = inputRowSelector.value;
  const pencilSelector = inputPencilSelector.value;
  const publishButtonText = inputBtnText.value;

  chrome.storage.local.set({
    continuousLoop,
    antiDuplicateShield,
    actionType,
    autoIncrementDates,
    pauseBetweenCyclesSeconds,
    actionDelaySeconds,
    rowSelector,
    pencilSelector,
    publishButtonText
  }, () => {
    addLogLine({
      timestamp: new Date().toLocaleTimeString(),
      type: "success",
      message: "Réglages enregistrés avec succès."
    });

    // Mettre à jour la configuration du script en cours d'exécution
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0] && tabs[0].url.includes("timocom.com")) {
        chrome.tabs.sendMessage(tabs[0].id, { action: "updateConfig" }).catch(() => {});
      }
    });
  });
});

// Déplier Paramètres
settingsToggle.addEventListener('click', () => {
  const isVisible = settingsContent.classList.contains('visible');
  if (isVisible) {
    settingsContent.classList.remove('visible');
    settingsArrow.innerText = '▼';
  } else {
    settingsContent.classList.add('visible');
    settingsArrow.innerText = '▲';
  }
});

document.addEventListener('DOMContentLoaded', init);
`
  },
  {
    name: "background.js",
    path: "background.js",
    language: "javascript",
    description: "Le script d'arrière-plan de l'extension (Service Worker). Il écoute les alarmes de temps de Chrome et maintient l'extension éveillée pour s'assurer que les cycles périodiques d'actualisation continuent même si le popup est fermé.",
    content: `// Service Worker d'Arrière-Plan
chrome.runtime.onInstalled.addListener(() => {
  console.log("[TIMOCOM Auto-Refresher] Extension installée v1.2.5 (Bouclier anti-doublons actif).");
  
  // Initialiser les valeurs par défaut si elles n'existent pas
  chrome.storage.local.get([
    'isRunning', 
    'continuousLoop',
    'antiDuplicateShield',
    'actionType',
    'pauseBetweenCyclesSeconds',
    'cycleIntervalMinutes', 
    'actionDelaySeconds', 
    'autoIncrementDates', 
    'rowSelector', 
    'pencilSelector', 
    'publishButtonText'
  ], (result) => {
    const defaults = {};
    if (result.isRunning === undefined) defaults.isRunning = false;
    if (result.continuousLoop === undefined) defaults.continuousLoop = true;
    if (result.antiDuplicateShield === undefined) defaults.antiDuplicateShield = true;
    if (result.actionType === undefined) defaults.actionType = "republish";
    if (result.pauseBetweenCyclesSeconds === undefined) defaults.pauseBetweenCyclesSeconds = 15;
    if (result.cycleIntervalMinutes === undefined) defaults.cycleIntervalMinutes = 15;
    if (result.actionDelaySeconds === undefined) defaults.actionDelaySeconds = 2.5;
    if (result.autoIncrementDates === undefined) defaults.autoIncrementDates = false;
    if (result.rowSelector === undefined) defaults.rowSelector = "tr, [role='row'], .tc-table-row";
    if (result.pencilSelector === undefined) defaults.pencilSelector = "button[title*='Modifier'], [aria-label*='Modifier'], .fa-pencil, .fa-edit";
    if (result.publishButtonText === undefined) defaults.publishButtonText = "Nouvelle publication";
    
    if (Object.keys(defaults).length > 0) {
      chrome.storage.local.set(defaults);
    }
  });
});

// Écouter les changements d'état d'automatisation pour vider les anciennes alarmes si besoin
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') {
    if (changes.isRunning) {
      chrome.storage.local.get(['isRunning'], (res) => {
        if (!res.isRunning) {
          if (typeof chrome !== 'undefined' && chrome.alarms) {
            chrome.alarms.clearAll();
            console.log("[TIMOCOM Auto-Refresher] Toutes les alarmes d'arrière-plan ont été nettoyées.");
          }
        }
      });
    }
  }
});
`
  }
];
