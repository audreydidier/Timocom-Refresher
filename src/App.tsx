import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  Download, 
  FileCode, 
  Check, 
  Copy, 
  ArrowRight, 
  Chrome, 
  Settings, 
  HelpCircle, 
  List, 
  Calendar, 
  Pencil, 
  Trash2, 
  Copy as CopyIcon, 
  Share2, 
  ChevronRight, 
  X, 
  ExternalLink,
  Terminal,
  Activity,
  User,
  Search,
  CheckSquare,
  Square,
  ShieldCheck,
  AlertTriangle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { extensionFiles } from './extensionCode';
import { FreightOffer, LogEntry, ExtensionFile } from './types';
import JSZip from 'jszip';

// initial mock freight offers matching Photo 1 and Photo 3
const INITIAL_OFFERS: FreightOffer[] = [
  {
    id: "off-1",
    selected: false,
    dateDep: "20/07",
    origPays: "AT",
    origCp: "3300",
    origVille: "Amstetten",
    dateLiv: "21/07",
    destPays: "RO",
    destCp: "300517",
    destVille: "Timişoara",
    km: 661,
    ratio: "1/1",
    longueur: "13,60",
    poids: "24,00",
    carrosserie: "Tautliner, Mega",
    equipement: "Panneau A",
    contact: "Audrey DIDIER",
    status: 'idle'
  },
  {
    id: "off-2",
    selected: false,
    dateDep: "29/07 +1",
    origPays: "AT",
    origCp: "4600",
    origVille: "Wels",
    dateLiv: "30/07 +1",
    destPays: "DE",
    destCp: "75173",
    destVille: "Pforzheim (DE)",
    km: 468,
    ratio: "1/1",
    longueur: "13,60",
    poids: "24,00",
    carrosserie: "Bâche, Tautliner, Fon...",
    equipement: "-",
    contact: "Audrey DIDIER",
    status: 'idle'
  },
  {
    id: "off-3",
    selected: true, // Selected by default in Photo 1
    dateDep: "27/07 +1",
    origPays: "AT",
    origCp: "4600",
    origVille: "Wels",
    dateLiv: "28/07 +1",
    destPays: "IT",
    destCp: "84013",
    destVille: "Cava de' Tirreni",
    km: 1268,
    ratio: "1/1",
    longueur: "13,60",
    poids: "25,00",
    carrosserie: "Tautliner, Mega",
    equipement: "-",
    contact: "Audrey DIDIER",
    status: 'idle'
  },
  {
    id: "off-4",
    selected: false,
    dateDep: "20/07 +1",
    origPays: "AT",
    origCp: "8530",
    origVille: "Deutschlandsberg",
    dateLiv: "21/07 +1",
    destPays: "AT",
    destCp: "6200",
    destVille: "Jenbach",
    km: 465,
    ratio: "1/1",
    longueur: "13,60",
    poids: "24,00",
    carrosserie: "Tautliner, Mega",
    equipement: "-",
    contact: "Audrey DIDIER",
    status: 'idle'
  },
  {
    id: "off-5",
    selected: false,
    dateDep: "28/07 +1",
    origPays: "AT",
    origCp: "8720",
    origVille: "Knittelfeld",
    dateLiv: "29/07 +1",
    destPays: "PL",
    destCp: "51-315",
    destVille: "Wroclaw (PL)",
    km: 628,
    ratio: "1/1",
    longueur: "13,60",
    poids: "20,60",
    carrosserie: "Tautliner, Mega",
    equipement: "-",
    contact: "Audrey DIDIER",
    status: 'idle'
  },
  {
    id: "off-6",
    selected: false,
    dateDep: "24/07 +3",
    origPays: "AT",
    origCp: "8720",
    origVille: "Knittelfeld",
    dateLiv: "27/07 +1",
    destPays: "ES",
    destCp: "28001",
    destVille: "Madrid",
    km: 2192,
    ratio: "1/1",
    longueur: "13,60",
    poids: "24,50",
    carrosserie: "Mega",
    equipement: "-",
    contact: "Audrey DIDIER",
    status: 'idle'
  },
  {
    id: "off-7",
    selected: false,
    dateDep: "17/07 +5",
    origPays: "AT",
    origCp: "8720",
    origVille: "Knittelfeld",
    dateLiv: "17/07 +6",
    destPays: "PT",
    destCp: "4700",
    destVille: "Braga",
    km: 2591,
    ratio: "1/1",
    longueur: "13,60",
    poids: "24,00",
    carrosserie: "Tautliner, Mega",
    equipement: "-",
    contact: "Audrey DIDIER",
    status: 'idle'
  },
  {
    id: "off-8",
    selected: false,
    dateDep: "23/07 +1",
    origPays: "AT",
    origCp: "8720",
    origVille: "Knittelfeld",
    dateLiv: "24/07 +3",
    destPays: "FR",
    destCp: "40100",
    destVille: "Dax",
    km: 1775,
    ratio: "1/1",
    longueur: "13,60",
    poids: "24,00",
    carrosserie: "Bâche, Tautliner, Fon...",
    equipement: "-",
    contact: "Audrey DIDIER",
    status: 'idle'
  }
];

export default function App() {
  // Simulator State
  const [offers, setOffers] = useState<FreightOffer[]>(INITIAL_OFFERS);
  
  // Ref for always tracking current rows in async demo loop (handles dynamic shuffling)
  const offersRef = useRef(offers);
  useEffect(() => {
    offersRef.current = offers;
  }, [offers]);

  const [selectedFile, setSelectedFile] = useState<ExtensionFile>(extensionFiles[0]);
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const [hoveredRowId, setHoveredRowId] = useState<string | null>(null);
  
  // Editor side panel state
  const [editingOffer, setEditingOffer] = useState<FreightOffer | null>(null);
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(false);

  // Automation demo state
  const [isAutomating, setIsAutomating] = useState(false);
  const [continuousLoop, setContinuousLoop] = useState<boolean>(true); // Mode cycle continu
  const [antiDuplicateShield, setAntiDuplicateShield] = useState<boolean>(true); // Bouclier anti-doublons 1-clic
  const [actionType, setActionType] = useState<'republish' | 'save'>('republish'); // Nouvelle publication ou Enregistrer
  const [showDiagnostic, setShowDiagnostic] = useState<boolean>(true);
  const [pauseBetweenCycles, setPauseBetweenCycles] = useState<number>(5); // secondes de pause démo
  const [currentCycle, setCurrentCycle] = useState<number>(1);
  const [automationSpeed, setAutomationSpeed] = useState<number>(2.5); // seconds
  const [automationInterval, setAutomationInterval] = useState<number>(15); // minutes
  const [autoIncrementDates, setAutoIncrementDates] = useState<boolean>(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [currentProcessingIndex, setCurrentProcessingIndex] = useState<number | null>(null);
  const [lastCycleTime, setLastCycleTime] = useState<string | null>(null);
  
  // Ref for logging panel container to auto-scroll internally
  const logsContainerRef = useRef<HTMLDivElement>(null);

  // Add simulated log
  const addLog = (message: string, type: LogEntry['type'] = 'info') => {
    const newLog: LogEntry = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toLocaleTimeString(),
      type: type,
      message: message
    };
    setLogs(prev => [...prev, newLog]);
  };

  useEffect(() => {
    if (logsContainerRef.current) {
      logsContainerRef.current.scrollTop = logsContainerRef.current.scrollHeight;
    }
  }, [logs]);

  // Initial welcome logs
  useEffect(() => {
    addLog("Simulateur TIMOCOM prêt.", "info");
    addLog("Vous pouvez tester l'automatisation de manière interactive ou télécharger l'extension Chrome ci-dessous.", "info");
  }, []);

  // Handle single manual edit action
  const handleOpenEdit = (offer: FreightOffer) => {
    setEditingOffer(offer);
    setIsSidePanelOpen(true);
    addLog(`Éditeur ouvert pour l'offre : ${offer.origVille} ➔ ${offer.destVille}`, "info");
  };

  const handlePublish = (offerId: string) => {
    setOffers(prev => prev.map(off => {
      if (off.id === offerId) {
        addLog(`Offre ${off.origVille} ➔ ${off.destVille} republiée avec succès ! (Date mise à jour)`, "success");
        return { ...off, status: 'updated', lastUpdated: new Date().toLocaleTimeString() };
      }
      return off;
    }));
    setIsSidePanelOpen(false);
    setEditingOffer(null);
  };

  // Run full automatic cycle simulation
  useEffect(() => {
    let cancel = false;
    
    const runDemoCycle = async () => {
      if (!isAutomating) return;
      
      let cycleNumber = 1;

      while (isAutomating && !cancel) {
        setCurrentCycle(cycleNumber);
        addLog(`--- DÉBUT DU CYCLE N°${cycleNumber} D'AUTOPUBLICATION ---`, "info");
        addLog("Méthode de signature : Pour parer aux perturbations d'ordre, l'algorithme identifie chaque ligne par ses données uniques.", "info");
        addLog(`Nombre d'offres initiales détectées : ${offersRef.current.length}`, "info");

        // Reset offer status to idle before starting each cycle
        setOffers(prev => prev.map(o => ({ ...o, status: 'idle' })));
        await sleep(800);

        const processedIds = new Set<string>();
        let completedCount = 0;
        
        while (isAutomating && !cancel) {
          // Lire la liste actuelle et dynamique des offres pour trouver la première non traitée
          const currentList = offersRef.current;
          const targetOffer = currentList.find(o => !processedIds.has(o.id));

          // Si toutes ont été traitées dans ce cycle
          if (!targetOffer) {
            setCurrentProcessingIndex(null);
            setLastCycleTime(new Date().toLocaleTimeString());
            addLog(`=== Fin du cycle N°${cycleNumber} ! ${processedIds.size} offres actualisées. ===`, "success");
            break;
          }

          const offerId = targetOffer.id;
          completedCount++;
          
          // Mettre en évidence l'offre en cours de traitement
          setCurrentProcessingIndex(currentList.indexOf(targetOffer));
          setOffers(prev => prev.map(o => o.id === offerId ? { ...o, status: 'updating' } : o));

          addLog(`[Cycle ${cycleNumber} - Offre ${completedCount}/${currentList.length}] Cible : ${targetOffer.origVille} ➔ ${targetOffer.destVille}`, "info");
          
          // Étape 1 : Simulation du Survol (Hover)
          setHoveredRowId(offerId);
          await sleep(700);
          if (cancel || !isAutomating) break;

          // Étape 2 : Clic sur le bouton de modification (Crayon)
          addLog(`[Offre ${completedCount}] Survol actif. Clic sur le bouton de modification (Crayon)...`, "click");
          await sleep(600);
          if (cancel || !isAutomating) break;
          
          // Ouvrir le volet d'édition
          setEditingOffer(targetOffer);
          setIsSidePanelOpen(true);
          addLog(`[Offre ${completedCount}] Volet latéral d'édition ouvert.`, "wait");
          await sleep(automationSpeed * 1000 * 0.4);
          if (cancel || !isAutomating) break;

          // Étape Optionnelle : Ajustement des dates
          if (autoIncrementDates) {
            addLog(`[Offre ${completedCount}] Ajustement des dates : Décalage chargement & livraison (+1 jour)...`, "info");
            await sleep(800);
            if (cancel || !isAutomating) break;
          }

          // Étape 3 : Validation 1-clic strict
          const targetActionLabel = actionType === 'save' ? "Enregistrer les modifications" : "Nouvelle publication";
          if (antiDuplicateShield) {
            addLog(`🛡️ [Anti-doublon] Clic UNIQUE sur "${targetActionLabel}" + verrouillage bouton (pas de 2ème clic)`, "click");
          } else {
            addLog(`[Offre ${completedCount}] Clic sur "${targetActionLabel}"...`, "click");
          }
          await sleep(800);
          if (cancel || !isAutomating) break;

          if (antiDuplicateShield) {
            addLog(`🛡️ [Anti-doublon] Attente du retour du tableau + verrouillage intra-cycle activé.`, "wait");
            await sleep(500);
          }

          // Simuler la republication : l'offre est mise à jour ET remonte en haut de la liste
          setOffers(prev => {
            const idx = prev.findIndex(o => o.id === offerId);
            if (idx > -1) {
              const nextList = [...prev];
              const [item] = nextList.splice(idx, 1);
              const updatedItem = { 
                ...item, 
                status: 'updated' as const, 
                lastUpdated: new Date().toLocaleTimeString() 
              };
              return [updatedItem, ...nextList];
            }
            return prev;
          });

          addLog(`[Offre ${completedCount}] Succès ! L'offre ${targetOffer.origVille} ➔ ${targetOffer.destVille} est actualisée sans doublon.`, "success");
          await sleep(600);
          if (cancel || !isAutomating) break;

          // Étape 4 : Fermeture requise du volet
          setIsSidePanelOpen(false);
          setEditingOffer(null);
          setHoveredRowId(null);

          // Enregistrer que cette offre a été traitée avec succès
          processedIds.add(offerId);

          // Pause d'attente entre deux lignes
          await sleep(800);
        }

        if (cancel || !isAutomating) break;

        // Si le mode cycle continu est activé, on attend la pause puis on recommence depuis la 1ère ligne
        if (continuousLoop) {
          addLog(`🔄 Mode Cycle Continu actif : Reprise automatique de la première ligne dans ${pauseBetweenCycles} secondes...`, "warning");
          for (let sec = pauseBetweenCycles; sec > 0; sec--) {
            if (cancel || !isAutomating) break;
            await sleep(1000);
          }
          if (cancel || !isAutomating) break;
          cycleNumber++;
        } else {
          addLog("Mode passage unique terminé. L'automatisation s'arrête.", "success");
          setIsAutomating(false);
          break;
        }
      }
    };

    if (isAutomating) {
      runDemoCycle();
    } else {
      setCurrentProcessingIndex(null);
    }

    return () => {
      cancel = true;
    };
  }, [isAutomating, continuousLoop, pauseBetweenCycles, autoIncrementDates, antiDuplicateShield, actionType]);

  const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

  const handleCopyFile = (file: ExtensionFile) => {
    navigator.clipboard.writeText(file.content);
    setCopiedFile(file.name);
    setTimeout(() => setCopiedFile(null), 2000);
  };

  // Compile extension and download ZIP
  const handleDownloadZip = async (mode: 'standard' | 'with-dates' = 'with-dates') => {
    setIsZipping(true);
    const modeLabel = mode === 'with-dates' ? "avec ajustement des dates (+1j)" : "actualisation seule";
    addLog(`Génération de l'extension Chrome (${modeLabel})...`, "info");
    
    try {
      const zip = new JSZip();
      
      // Add text files with dynamic default configuration based on mode
      extensionFiles.forEach(file => {
        let fileContent = file.content;
        
        if (file.name === 'content.js') {
          if (mode === 'standard') {
            fileContent = fileContent.replace(/autoIncrementDates:\s*true/g, 'autoIncrementDates: false');
          } else {
            fileContent = fileContent.replace(/autoIncrementDates:\s*false/g, 'autoIncrementDates: true');
          }
        }
        
        zip.file(file.path, fileContent);
      });
      
      // Draw standard extension icon in Canvas and write to ZIP
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Draw elegant gradient background
        const grad = ctx.createLinearGradient(0, 0, 128, 128);
        grad.addColorStop(0, mode === 'with-dates' ? '#0d9488' : '#0284c7');
        grad.addColorStop(1, mode === 'with-dates' ? '#0f766e' : '#0369a1');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(64, 64, 60, 0, Math.PI * 2);
        ctx.fill();
        
        // White border
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.stroke();
        
        // Draw dynamic refresh arrow
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(64, 64, 30, -Math.PI/4, 5*Math.PI/4);
        ctx.stroke();

        // Arrow head
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(85, 30);
        ctx.lineTo(98, 52);
        ctx.lineTo(72, 45);
        ctx.closePath();
        ctx.fill();

        // Subtext "TC" (TIMOCOM) in the center
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 20px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('TC', 64, 71);
      }
      
      const iconBlob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
      if (iconBlob) {
        zip.file('icon.png', iconBlob);
      }
      
      // Generate Zip blob
      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      a.download = mode === 'with-dates' ? 'timocom-auto-refresher-avec-dates.zip' : 'timocom-auto-refresher-standard.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      
      addLog(`Extension .zip (${modeLabel}) générée et téléchargée ! Prête à l'installation.`, "success");
    } catch (err) {
      addLog("Erreur de génération du fichier ZIP.", "error");
      console.error(err);
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans" id="app-root">
      
      {/* Top Header Bar */}
      <header className="border-b border-slate-800 bg-slate-950 px-6 py-4 flex flex-wrap items-center justify-between gap-4" id="app-header">
        <div className="flex items-center gap-3">
          <div className="bg-sky-600 p-2 rounded-lg text-white">
            <Activity className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">TIMOCOM Auto-Refresher</h1>
            <p className="text-xs text-slate-400">Générateur d'Extension Chrome & Simulateur d'Automatisation de Fret</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <button 
            onClick={() => handleDownloadZip('with-dates')}
            disabled={isZipping}
            className="flex items-center gap-2 bg-sky-600 hover:bg-sky-500 disabled:bg-sky-800 text-white px-4 py-2 rounded-lg font-medium transition duration-200 text-sm shadow-md cursor-pointer"
            id="download-btn-header"
          >
            {isZipping ? (
              <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full"></span>
            ) : (
              <Download className="h-4 w-4" />
            )}
            Télécharger l'Extension (.zip)
          </button>
          
          <a 
            href="#install-guide" 
            className="flex items-center gap-1.5 border border-slate-700 hover:bg-slate-800 text-slate-300 px-3 py-2 rounded-lg text-sm font-medium transition duration-200"
          >
            <HelpCircle className="h-4 w-4" />
            Guide d'installation
          </a>
        </div>
      </header>

      {/* Main Content Dashboard */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6" id="dashboard-main">
        
        {/* LEFT COLUMN: SIMULATOR (8 cols on large screen) */}
        <section className="lg:col-span-8 flex flex-col gap-6" id="simulator-section">

          {/* DIAGNOSTIC ARRIÈRE-PLAN & ANTI-DOUBLONS */}
          <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-sky-950/40 border border-amber-600/30 rounded-xl p-4 shadow-lg">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 bg-amber-500/20 text-amber-400 rounded-lg shrink-0 mt-0.5">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-amber-200">
                      Correctif Anti-Doublons &amp; Fenêtre en Arrière-Plan (v1.2.5)
                    </h3>
                    <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Check className="h-3 w-3" /> Protégé
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    Ce n'est pas un manque de RAM : le mode arrière-plan ralentit l'interface TIMOCOM et déclenchait un second clic automatique (d'où les <strong className="text-amber-300">DOUBLON ×2</strong>).
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowDiagnostic(!showDiagnostic)}
                className="text-xs text-amber-400 hover:text-amber-300 underline shrink-0 cursor-pointer pt-1"
              >
                {showDiagnostic ? "Masquer" : "Détails"}
              </button>
            </div>

            {showDiagnostic && (
              <div className="mt-4 pt-4 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-red-400 text-[11px] uppercase tracking-wider">
                    <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                    Pourquoi ça faisait DOUBLON ×2 :
                  </div>
                  <ul className="space-y-1.5 text-slate-300 text-[11px] leading-relaxed list-disc list-inside">
                    <li>
                      <strong className="text-slate-100">Double-clic + Ralentissement arrière-plan :</strong> Le navigateur freine l'onglet caché ; le volet met plus de 1,2s à se fermer et l'ancien script re-cliquait une 2ème fois.
                    </li>
                    <li>
                      <strong className="text-slate-100">Badges externes dans Contact :</strong> Les étiquettes (<code className="text-amber-300">CANDIDE</code>, <code className="text-amber-300">DOUBLON ×2</code>) modifiaient la signature de la ligne.
                    </li>
                  </ul>
                </div>

                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-400 text-[11px] uppercase tracking-wider">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    Corrections de la v1.2.5 :
                  </div>
                  <ul className="space-y-1.5 text-slate-300 text-[11px] leading-relaxed list-disc list-inside">
                    <li>
                      <strong className="text-slate-100">1 clic unique + verrou par cycle :</strong> Suppression du 2ème clic et reprise complète de toutes les lignes au cycle suivant sans blocage de 10 min.
                    </li>
                    <li>
                      <strong className="text-slate-100">Défilement réel du tableau + signature immunisée :</strong> Scrolle la vraie liste TIMOCOM jusqu'à la dernière offre (même au-delà de 30 lignes) en ignorant Contact et dates.
                    </li>
                  </ul>
                </div>
              </div>
            )}
          </div>
          
          {/* Simulation Header & Automation Controls Card */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 shadow-lg flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex flex-col gap-1 w-full md:w-auto">
              <span className="text-xs font-semibold text-sky-400 uppercase tracking-wider flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Laboratoire de Test Interactif
              </span>
              <h2 className="text-lg font-bold text-slate-100">Simulateur TIMOCOM Live</h2>
              <p className="text-xs text-slate-400">Visualisez le comportement exact de l'extension Chrome sur l'interface de fret</p>
            </div>
            
            {/* Automation parameters and triggers */}
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
              <label className="flex items-center gap-1.5 border border-amber-600/40 bg-amber-950/30 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-amber-300 cursor-pointer hover:bg-amber-900/40 transition" title="Verrou 1-clic strict + Cooldown 10 min">
                <input 
                  type="checkbox" 
                  checked={antiDuplicateShield} 
                  onChange={(e) => setAntiDuplicateShield(e.target.checked)}
                  disabled={isAutomating}
                  className="rounded border-amber-700 bg-slate-900 text-amber-500 focus:ring-0 cursor-pointer"
                />
                <ShieldCheck className="h-3 w-3 text-amber-400" />
                Anti-Doublons
              </label>

              <div className="flex items-center gap-1 border border-slate-800 bg-slate-900 rounded-lg px-2 py-1.5">
                <label className="text-[11px] text-slate-400 font-medium">Bouton :</label>
                <select 
                  value={actionType} 
                  onChange={(e) => setActionType(e.target.value as 'republish' | 'save')}
                  disabled={isAutomating}
                  className="bg-transparent text-xs font-semibold text-slate-200 outline-none border-none cursor-pointer"
                >
                  <option value="republish" className="bg-slate-900">Nouvelle publ.</option>
                  <option value="save" className="bg-slate-900">Enregistrer</option>
                </select>
              </div>

              <label className="flex items-center gap-1.5 border border-slate-800 bg-slate-900 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-emerald-400 cursor-pointer hover:bg-slate-800/80 transition" title="Reprend automatiquement à la 1ère ligne après la dernière">
                <input 
                  type="checkbox" 
                  checked={continuousLoop} 
                  onChange={(e) => setContinuousLoop(e.target.checked)}
                  disabled={isAutomating}
                  className="rounded border-slate-700 bg-slate-800 text-emerald-500 focus:ring-0 cursor-pointer"
                />
                Cycle Continu
              </label>

              <label className="flex items-center gap-1.5 border border-slate-800 bg-slate-900 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-sky-400 cursor-pointer hover:bg-slate-800/80 transition">
                <input 
                  type="checkbox" 
                  checked={autoIncrementDates} 
                  onChange={(e) => setAutoIncrementDates(e.target.checked)}
                  disabled={isAutomating}
                  className="rounded border-slate-700 bg-slate-800 text-sky-500 focus:ring-0 cursor-pointer"
                />
                Dates (+1j)
              </label>

              <div className="flex items-center gap-1.5 border border-slate-800 bg-slate-900 rounded-lg px-2 py-1.5">
                <label className="text-[11px] text-slate-400 font-medium">Vitesse :</label>
                <select 
                  value={automationSpeed} 
                  onChange={(e) => setAutomationSpeed(Number(e.target.value))}
                  disabled={isAutomating}
                  className="bg-transparent text-xs font-semibold text-slate-200 outline-none border-none cursor-pointer"
                >
                  <option value={1} className="bg-slate-900">Rapide (1s)</option>
                  <option value={2.5} className="bg-slate-900">Normal (2.5s)</option>
                  <option value={5} className="bg-slate-900">Humain (5s)</option>
                </select>
              </div>
              
              <button
                onClick={() => setIsAutomating(!isAutomating)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-xs transition duration-200 cursor-pointer ${
                  isAutomating 
                    ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-900/40' 
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/40'
                } shadow-md`}
              >
                {isAutomating ? (
                  <>
                    <Pause className="h-3.5 w-3.5" /> Suspendre
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" /> Lancer Démo
                  </>
                )}
              </button>

              <button
                onClick={() => {
                  setOffers(INITIAL_OFFERS);
                  setLogs([]);
                  setCurrentCycle(1);
                  addLog("Simulateur réinitialisé.", "info");
                }}
                className="p-2 border border-slate-800 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-200 transition"
                title="Réinitialiser"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Simulated TIMOCOM Browser Area */}
          <div className="border border-slate-800 rounded-xl overflow-hidden shadow-2xl bg-white text-slate-800 relative min-h-[480px] flex flex-col" id="timocom-browser-frame">
            
            {/* TIMOCOM Blue Top bar (Photo 1) */}
            <div className="bg-[#005a9c] text-white px-3 py-2 flex items-center justify-between text-xs font-semibold select-none">
              <div className="flex items-center gap-3">
                <span className="font-extrabold text-[15px] tracking-wider text-white">TIMOCOM</span>
                <span className="bg-[#0284c7] hover:bg-sky-500 text-white px-2.5 py-1 rounded text-[11px] font-bold transition cursor-pointer">Créer</span>
              </div>
              
              <div className="flex-1 max-w-sm mx-6 hidden md:block">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1.5 h-3 w-3 text-slate-400" />
                  <input 
                    type="text" 
                    placeholder="Recherche d'entreprise" 
                    readOnly
                    className="w-full bg-slate-100/10 text-white placeholder-slate-300 text-xs rounded pl-7 pr-2 py-1 border-none focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-[11px] opacity-90 hidden sm:inline">TC ID: 315573</span>
                <div className="w-5.5 h-5.5 bg-sky-200 text-sky-800 rounded-full flex items-center justify-center font-bold text-[10px]">
                  AD
                </div>
              </div>
            </div>

            {/* TIMOCOM Tab Sub-Header */}
            <div className="bg-[#f0f4f8] border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs select-none">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 font-bold text-slate-700 bg-white border border-slate-300 px-2.5 py-1.5 rounded-t-md border-b-white translate-y-[5px]">
                  <span className="w-3.5 h-3.5 bg-red-600 rounded-sm text-white flex items-center justify-center font-bold text-[9px]">F</span>
                  Proposer du fret
                </div>
                <button className="bg-[#0070c0] hover:bg-blue-600 text-white px-2.5 py-1 rounded font-bold shadow-sm cursor-pointer">+ Nouveau fret</button>
                <button className="border border-slate-300 text-slate-600 hover:bg-slate-100 px-2 py-1 rounded bg-white">Générer ▾</button>
                <button className="border border-slate-300 text-slate-600 hover:bg-slate-100 px-2 py-1 rounded bg-white">Sélectionner un modèle ▾</button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <span className="bg-white px-2 py-1 rounded border border-slate-200">Offres par utilisateur: <strong className="text-slate-800">DIDIER, Audrey x</strong></span>
              </div>
            </div>

            {/* TIMOCOM Main Workspace Layout */}
            <div className="flex-1 flex overflow-hidden relative">
              
              {/* Left Main Table (Photo 1) */}
              <div className="flex-1 overflow-x-auto p-4 bg-slate-50">
                <table className="w-full text-[11px] text-left border-collapse bg-white shadow-sm rounded-lg overflow-hidden border border-slate-200">
                  <thead>
                    <tr className="bg-[#3b6d91] text-white font-semibold select-none">
                      <th className="p-2 border-r border-[#2d5270] text-center w-8">
                        <input type="checkbox" className="rounded" readOnly />
                      </th>
                      <th className="p-2 border-r border-[#2d5270] w-12">
                        <Calendar className="h-3 w-3 inline-block" />
                      </th>
                      <th className="p-2 border-r border-[#2d5270] w-36">Ville de chargement</th>
                      <th className="p-2 border-r border-[#2d5270] w-12">
                        <Calendar className="h-3 w-3 inline-block" />
                      </th>
                      <th className="p-2 border-r border-[#2d5270] w-36">Ville de livraison</th>
                      <th className="p-2 border-r border-[#2d5270] w-14 text-right">km</th>
                      <th className="p-2 border-r border-[#2d5270] w-12 text-center">Ratio</th>
                      <th className="p-2 border-r border-[#2d5270] w-14 text-center">Longueur</th>
                      <th className="p-2 border-r border-[#2d5270] w-12 text-center">Poids</th>
                      <th className="p-2 border-r border-[#2d5270] w-28">Carrosserie</th>
                      <th className="p-2 border-r border-[#2d5270] w-20">Équipement</th>
                      <th className="p-2">Contact</th>
                    </tr>
                  </thead>
                  <tbody>
                    {offers.map((offer, idx) => {
                      const isHovered = hoveredRowId === offer.id;
                      const isCurrentlyUpdating = offer.status === 'updating';
                      const isCurrentlyUpdated = offer.status === 'updated';
                      
                      return (
                        <tr 
                          key={offer.id}
                          onMouseEnter={() => !isAutomating && setHoveredRowId(offer.id)}
                          onMouseLeave={() => !isAutomating && setHoveredRowId(null)}
                          className={`border-b border-slate-200 align-middle transition relative group ${
                            isCurrentlyUpdating 
                              ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-l-4 border-l-amber-500' 
                              : isCurrentlyUpdated 
                                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-l-4 border-l-emerald-500' 
                                : offer.selected 
                                  ? 'bg-[#e2eaf4] hover:bg-[#d5e2f1]' 
                                  : 'hover:bg-[#f3f7fa]'
                          }`}
                        >
                          {/* Selection Checkbox */}
                          <td className="p-2 border-r border-slate-200 text-center">
                            <input 
                              type="checkbox" 
                              checked={offer.selected}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setOffers(prev => prev.map(o => o.id === offer.id ? { ...o, selected: checked } : o));
                              }}
                              className="rounded cursor-pointer"
                            />
                          </td>

                          {/* Loading Date */}
                          <td className="p-2 border-r border-slate-200 font-medium text-slate-700 whitespace-nowrap">
                            {offer.dateDep}
                          </td>

                          {/* Origin Country / CP / City */}
                          <td className="p-2 border-r border-slate-200 text-slate-700">
                            <div className="flex items-center gap-1">
                              <span className="font-bold text-[#005a9c]">{offer.origPays}</span>
                              <span className="text-[10px] text-slate-500">{offer.origCp}</span>
                              <span className="font-medium max-w-[90px] truncate" title={offer.origVille}>{offer.origVille}</span>
                            </div>
                          </td>

                          {/* Delivery Date */}
                          <td className="p-2 border-r border-slate-200 text-slate-500 whitespace-nowrap">
                            {offer.dateLiv}
                          </td>

                          {/* Destination Country / CP / City */}
                          <td className="p-2 border-r border-slate-200 text-slate-700">
                            <div className="flex items-center gap-1">
                              <span className="font-bold text-teal-600">{offer.destPays}</span>
                              <span className="text-[10px] text-slate-500">{offer.destCp}</span>
                              <span className="font-medium max-w-[90px] truncate" title={offer.destVille}>{offer.destVille}</span>
                            </div>
                          </td>

                          {/* Distance (km) */}
                          <td className="p-2 border-r border-slate-200 text-right font-medium text-slate-800">
                            {offer.km}
                          </td>

                          {/* Loading Ratio */}
                          <td className="p-2 border-r border-slate-200 text-center text-slate-500">
                            {offer.ratio}
                          </td>

                          {/* Length (m) */}
                          <td className="p-2 border-r border-slate-200 text-center font-mono">
                            {offer.longueur} m
                          </td>

                          {/* Weight (t) */}
                          <td className="p-2 border-r border-slate-200 text-center font-mono text-slate-800">
                            {offer.poids} t
                          </td>

                          {/* Body Types */}
                          <td className="p-2 border-r border-slate-200 truncate max-w-[100px] text-slate-600 font-medium" title={offer.carrosserie}>
                            {offer.carrosserie}
                          </td>

                          {/* Equipment */}
                          <td className="p-2 border-r border-slate-200 text-slate-500 truncate" title={offer.equipement}>
                            {offer.equipement}
                          </td>

                          {/* Contact Column with Hover Buttons (Photo 3) */}
                          <td className="p-2 text-slate-600 relative flex items-center justify-between gap-1 min-h-[36px]">
                            
                            {/* Static content or action logs */}
                            {isCurrentlyUpdating && (
                              <span className="text-[10px] text-amber-600 font-bold animate-pulse">En cours d'actualisation...</span>
                            )}
                            
                            {isCurrentlyUpdated && (
                              <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                                <Check className="h-3 w-3" /> Mis à jour à {offer.lastUpdated}
                              </span>
                            )}
                            
                            {!isCurrentlyUpdating && !isCurrentlyUpdated && (
                              <span className="truncate max-w-[80px]">{offer.contact}</span>
                            )}

                            {/* Floating Action Buttons when Hovered (Photo 3) */}
                            {isHovered && (
                              <div className="absolute right-1 top-1/2 -translate-y-1/2 bg-white/95 border border-slate-300 rounded shadow-md flex items-center gap-0.5 px-1 py-0.5 z-10 animate-fade-in">
                                <button
                                  onClick={() => handleOpenEdit(offer)}
                                  className="p-1 hover:bg-sky-100 text-sky-700 rounded transition"
                                  title="Modifier"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  className="p-1 hover:bg-slate-100 text-slate-600 rounded"
                                  title="Dupliquer"
                                  disabled
                                >
                                  <CopyIcon className="h-3 w-3" />
                                </button>
                                <button
                                  className="p-1 hover:bg-red-100 text-red-600 rounded"
                                  title="Supprimer"
                                  disabled
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                                <button
                                  className="p-1 hover:bg-slate-100 text-slate-600 rounded"
                                  title="Partager"
                                  disabled
                                >
                                  <Share2 className="h-3 w-3 animate-pulse" />
                                </button>
                              </div>
                            )}

                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Slide-out Sidebar Panel Simulator (Photo 2) */}
              <AnimatePresence>
                {isSidePanelOpen && editingOffer && (
                  <motion.div 
                    initial={{ x: '100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '100%' }}
                    transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                    className="absolute right-0 top-0 bottom-0 w-[420px] max-w-full bg-white border-l-2 border-slate-300 shadow-2xl flex flex-col z-20 text-slate-800"
                    id="timocom-side-panel"
                  >
                    {/* Header (Photo 2) */}
                    <div className="bg-[#59788e] text-white px-4 py-3 flex items-center justify-between text-xs font-bold select-none">
                      <div className="flex items-center gap-2">
                        <span className="uppercase tracking-wider">Modifer l'offre :</span>
                        <span className="text-white font-extrabold text-[13px]">
                          {editingOffer.origPays} {editingOffer.origVille} ➔ {editingOffer.destPays} {editingOffer.destVille}
                        </span>
                      </div>
                      <button 
                        onClick={() => {
                          setIsSidePanelOpen(false);
                          setEditingOffer(null);
                        }}
                        className="text-white/80 hover:text-white p-1 hover:bg-white/10 rounded cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Editor Form Panel Scrollable Area */}
                    <div className="flex-1 overflow-y-auto p-4 text-[11px] space-y-4 select-none">
                      
                      {/* Section: Points de chargement */}
                      <div className="border border-slate-200 rounded p-3 bg-slate-50 space-y-2">
                        <h4 className="font-bold text-[#3b6d91] uppercase border-b border-slate-200 pb-1 text-[10px]">Points de chargement et de livraison</h4>
                        <div className="grid grid-cols-12 gap-2">
                          <div className="col-span-3">
                            <label className="text-[10px] text-slate-500 block">Pays</label>
                            <input type="text" value={editingOffer.origPays} readOnly className="w-full bg-white border border-slate-300 p-1 rounded font-bold text-center" />
                          </div>
                          <div className="col-span-9">
                            <label className="text-[10px] text-slate-500 block">C.P., Ville</label>
                            <input type="text" value={`${editingOffer.origCp} - ${editingOffer.origVille}`} readOnly className="w-full bg-white border border-slate-300 p-1 rounded font-medium" />
                          </div>
                        </div>

                        <div className="grid grid-cols-12 gap-2">
                          <div className="col-span-3">
                            <label className="text-[10px] text-slate-500 block">Pays</label>
                            <input type="text" value={editingOffer.destPays} readOnly className="w-full bg-white border border-slate-300 p-1 rounded font-bold text-center" />
                          </div>
                          <div className="col-span-9">
                            <label className="text-[10px] text-slate-500 block">C.P., Ville</label>
                            <input type="text" value={`${editingOffer.destCp} - ${editingOffer.destVille}`} readOnly className="w-full bg-white border border-slate-300 p-1 rounded font-medium" />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <div>
                            <label className="text-[10px] text-slate-500 block">Date de chargement</label>
                            <input type="text" value="27/07/2026 - 28/07/2026" readOnly className="w-full bg-white border border-slate-300 p-1 rounded text-center" />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-500 block">Horaire de service</label>
                            <input type="text" value="08:00 - 15:00" readOnly className="w-full bg-white border border-slate-300 p-1 rounded text-center" />
                          </div>
                        </div>
                      </div>

                      {/* Section: Description du fret */}
                      <div className="border border-slate-200 rounded p-3 bg-slate-50 space-y-2">
                        <h4 className="font-bold text-[#3b6d91] uppercase border-b border-slate-200 pb-1 text-[10px]">Description du fret</h4>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-slate-500 block">Longueur *</label>
                            <input type="text" value={`${editingOffer.longueur} m`} readOnly className="w-full bg-white border border-slate-300 p-1 rounded text-center font-semibold" />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-500 block">Poids *</label>
                            <input type="text" value={`${editingOffer.poids} t`} readOnly className="w-full bg-white border border-slate-300 p-1 rounded text-center font-semibold" />
                          </div>
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500 block">Nature du fret</label>
                          <input type="text" value="General goods" readOnly className="w-full bg-white border border-slate-300 p-1 rounded" />
                        </div>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {["Pallets", "Feed", "Recycling", "Steel", "Frozen"].map((chip) => (
                            <span key={chip} className="bg-sky-50 text-[#005a9c] border border-[#005a9c]/20 px-1.5 py-0.5 rounded text-[9px] font-medium">{chip}</span>
                          ))}
                        </div>
                      </div>

                      {/* Section: Type de camion requis */}
                      <div className="border border-slate-200 rounded p-3 bg-slate-50 space-y-2">
                        <h4 className="font-bold text-[#3b6d91] uppercase border-b border-slate-200 pb-1 text-[10px]">Type de camion requis</h4>
                        <div>
                          <label className="text-[10px] text-slate-500 block">Type de carrosserie</label>
                          <div className="flex gap-1">
                            <span className="bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded text-[9px] font-semibold">Mega x</span>
                            <span className="bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded text-[9px] font-semibold">Tautliner x</span>
                          </div>
                        </div>
                      </div>

                      {/* Section: Contact */}
                      <div className="border border-slate-200 rounded p-3 bg-slate-50 space-y-2">
                        <h4 className="font-bold text-[#3b6d91] uppercase border-b border-slate-200 pb-1 text-[10px]">Contact(s)</h4>
                        <div>
                          <label className="text-[10px] text-slate-500 block">Personne à contacter</label>
                          <input type="text" value={editingOffer.contact} readOnly className="w-full bg-slate-200 border border-slate-300 p-1 rounded font-semibold text-slate-700" />
                        </div>
                        <div className="flex gap-4 pt-1">
                          <label className="flex items-center gap-1 font-medium text-slate-600">
                            <input type="checkbox" defaultChecked readOnly className="rounded" /> Téléphone fixe
                          </label>
                          <label className="flex items-center gap-1 font-medium text-slate-600">
                            <input type="checkbox" defaultChecked readOnly className="rounded" /> Téléphone portable
                          </label>
                        </div>
                      </div>

                    </div>

                    {/* Bottom Actions Frame (Photo 2) */}
                    <div className="border-t border-slate-200 p-3 bg-slate-100 flex items-center justify-between select-none">
                      <button 
                        disabled
                        className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-600 font-bold px-3 py-2 rounded text-xs transition"
                      >
                        Enregistrer comme modèle
                      </button>
                      
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={() => {
                            setIsSidePanelOpen(false);
                            setEditingOffer(null);
                          }}
                          className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 px-3 py-2 rounded text-xs font-semibold cursor-pointer"
                        >
                          Annuler
                        </button>
                        
                        <button 
                          onClick={() => handlePublish(editingOffer.id)}
                          className="bg-[#0070c0] hover:bg-blue-600 text-white font-bold px-5 py-2 rounded text-xs shadow-md border-b-2 border-blue-800 cursor-pointer animate-pulse relative"
                          id="new-publish-btn-sim"
                        >
                          <span className="absolute -top-1 -right-1 flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                          </span>
                          Nouvelle publication
                        </button>
                      </div>
                    </div>

                  </motion.div>
                )}
              </AnimatePresence>

            </div>

            {/* Simulated Action Banner */}
            <div className="bg-slate-100 border-t border-slate-200 px-4 py-2 flex items-center justify-between text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span className="font-bold uppercase text-[9px] bg-slate-400 text-white px-1 py-0.5 rounded">Console</span>
                {isAutomating && continuousLoop && (
                  <span className="font-bold text-[10px] bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-full flex items-center gap-1 animate-pulse">
                    <RotateCcw className="h-2.5 w-2.5 animate-spin" /> Cycle N°{currentCycle} en cours
                  </span>
                )}
                <span className="font-mono text-[10px] text-slate-700">Dernier cycle : {lastCycleTime || "Aucun"}</span>
              </div>
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span> En attente
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span> Édition
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Actualisé
                </span>
              </div>
            </div>

          </div>

          {/* Simulated Activity Logs (Console style) */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden flex flex-col shadow-lg">
            <div className="bg-slate-900 px-4 py-2.5 border-b border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-300">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-sky-400" />
                <span>Console de l'Extension (Journaux du Content Script)</span>
              </div>
              <button 
                onClick={() => setLogs([])}
                className="text-[10px] text-slate-500 hover:text-slate-300 transition"
              >
                Effacer
              </button>
            </div>
            
            <div 
              ref={logsContainerRef}
              className="p-4 h-40 overflow-y-auto font-mono text-xs space-y-1 bg-slate-950 text-slate-300 scrollbar-thin scrollbar-thumb-slate-800"
            >
              {logs.length === 0 ? (
                <div className="text-slate-600 italic text-center pt-8">Aucun événement loggé. Lancez l'automatisation pour voir l'algorithme en action.</div>
              ) : (
                logs.map((log) => {
                  let colorClass = 'text-sky-400';
                  if (log.type === 'success') colorClass = 'text-emerald-400 font-semibold';
                  if (log.type === 'warning') colorClass = 'text-amber-400';
                  if (log.type === 'error') colorClass = 'text-red-400 font-bold animate-pulse';
                  if (log.type === 'click') colorClass = 'text-fuchsia-400 font-bold';
                  if (log.type === 'wait') colorClass = 'text-slate-400';

                  return (
                    <div key={log.id} className="flex gap-2 items-start border-b border-slate-900 pb-0.5">
                      <span className="text-slate-600 select-none text-[10px] pt-0.5">[{log.timestamp}]</span>
                      <span className={`${colorClass} flex-1`}>{log.message}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

        </section>

        {/* RIGHT COLUMN: DOWNLOADER & DOCUMENTATION (4 cols) */}
        <section className="lg:col-span-4 flex flex-col gap-6" id="documentation-section">
          
          {/* Download & Zip Quickcard */}
          <div className="bg-gradient-to-br from-slate-950 to-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <Chrome className="h-6 w-6 text-sky-400" />
              <h3 className="font-bold text-white text-base">Installer l'Extension</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Téléchargez l'extension Chrome sur mesure sous forme de fichier ZIP prêt à être chargé en 1 clic dans Chrome/Edge (`chrome://extensions`) :
            </p>
            
            <div className="flex flex-col gap-2.5">
              {/* Button Option 2 (Recommended with dates) */}
              <button
                onClick={() => handleDownloadZip('with-dates')}
                disabled={isZipping}
                className="flex items-center justify-between gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white font-bold py-3 px-3.5 rounded-xl shadow-lg hover:shadow-teal-500/20 active:scale-95 transition duration-200 cursor-pointer text-left"
                id="download-btn-dates"
              >
                <div className="flex flex-col">
                  <span className="text-xs font-extrabold flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-teal-200" /> Extension avec Ajustement Dates (+1j)
                  </span>
                  <span className="text-[10px] text-teal-100 opacity-90 font-normal">Modifie la date puis clique sur Nouvelle publication</span>
                </div>
                <Download className="h-4 w-4 shrink-0" />
              </button>

              {/* Button Option 1 (Standard refresh only) */}
              <button
                onClick={() => handleDownloadZip('standard')}
                disabled={isZipping}
                className="flex items-center justify-between gap-2 bg-gradient-to-r from-sky-700 to-blue-700 hover:from-sky-600 hover:to-blue-600 disabled:opacity-50 text-white font-bold py-2.5 px-3.5 rounded-xl shadow hover:shadow-sky-500/20 active:scale-95 transition duration-200 cursor-pointer text-left"
                id="download-btn-standard"
              >
                <div className="flex flex-col">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5 text-sky-200" /> Extension Standard (Actualisation Seule)
                  </span>
                  <span className="text-[10px] text-sky-100 opacity-80 font-normal">Republie sans modifier les champs de date</span>
                </div>
                <Download className="h-4 w-4 shrink-0" />
              </button>
            </div>
            
            <div className="border-t border-slate-800 pt-3 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span>Compatible Chrome, Edge, Brave, Opera</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span>Manifest V3 moderne et ultra-léger</span>
              </div>
            </div>
          </div>

          {/* Interactive File Explorer */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl shadow-lg overflow-hidden flex flex-col flex-1">
            <div className="bg-slate-900 p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileCode className="h-4 w-4 text-sky-400" />
                <span className="font-bold text-slate-200 text-sm">Fichiers Sources</span>
              </div>
              <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full">5 fichiers</span>
            </div>
            
            {/* File List */}
            <div className="p-3 border-b border-slate-800 flex gap-1.5 overflow-x-auto scrollbar-none bg-slate-950">
              {extensionFiles.map((file) => (
                <button
                  key={file.name}
                  onClick={() => setSelectedFile(file)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    selectedFile.name === file.name 
                      ? 'bg-sky-600 text-white shadow' 
                      : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  {file.name}
                </button>
              ))}
            </div>

            {/* File Content Display */}
            <div className="p-4 flex flex-col flex-1 gap-3 bg-slate-950">
              <p className="text-xs text-slate-400 leading-relaxed italic bg-slate-900/60 p-2.5 rounded-lg border border-slate-800/80">
                {selectedFile.description}
              </p>
              
              <div className="relative group flex-1 flex flex-col min-h-[220px]">
                <button
                  onClick={() => handleCopyFile(selectedFile)}
                  className="absolute right-2 top-2 p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded transition z-10"
                  title="Copier le code"
                >
                  {copiedFile === selectedFile.name ? (
                    <Check className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>

                <div className="bg-slate-900 p-3 rounded-lg border border-slate-800 overflow-x-auto font-mono text-xs text-sky-300 flex-1 max-h-[280px]">
                  <pre className="whitespace-pre">{selectedFile.content}</pre>
                </div>
              </div>
            </div>
          </div>

        </section>

      </main>

      {/* STEP BY STEP INSTALLATION GUIDE (French, clean & descriptive) */}
      <section className="bg-slate-950 border-t border-slate-800 py-10 px-6 mt-12" id="install-guide">
        <div className="max-w-4xl mx-auto space-y-8">
          
          <div className="text-center space-y-2">
            <h2 className="text-2xl font-bold text-white tracking-tight">Guide d'installation de l'Extension Chrome</h2>
            <p className="text-sm text-slate-400 max-w-xl mx-auto">
              Suivez ces instructions simples pour charger l'extension d'actualisation de fret directement sur votre navigateur Chrome.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl space-y-3 relative overflow-hidden">
              <span className="absolute top-3 right-3 text-3xl font-extrabold text-slate-800/80">1</span>
              <div className="w-8 h-8 bg-sky-900/40 text-sky-400 rounded-lg flex items-center justify-center font-bold">
                <Download className="h-4 w-4" />
              </div>
              <h4 className="font-bold text-slate-200 text-sm">Télécharger et Extraire</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Cliquez sur un des boutons de téléchargement ci-dessus (ex. <code className="text-sky-400">timocom-auto-refresher-avec-dates.zip</code>) — et non sur l'export du projet source — puis extrayez son contenu dans un dossier.
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl space-y-3 relative overflow-hidden">
              <span className="absolute top-3 right-3 text-3xl font-extrabold text-slate-800/80">2</span>
              <div className="w-8 h-8 bg-sky-900/40 text-sky-400 rounded-lg flex items-center justify-center font-bold">
                <Settings className="h-4 w-4" />
              </div>
              <h4 className="font-bold text-slate-200 text-sm">Mode Développeur</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Ouvrez Google Chrome ou Edge, saisissez <code className="text-sky-400">chrome://extensions/</code> dans la barre d'adresse, appuyez sur Entrée, et activez le commutateur <b>"Mode développeur"</b>.
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl space-y-3 relative overflow-hidden">
              <span className="absolute top-3 right-3 text-3xl font-extrabold text-slate-800/80">3</span>
              <div className="w-8 h-8 bg-sky-900/40 text-sky-400 rounded-lg flex items-center justify-center font-bold">
                <Chrome className="h-4 w-4" />
              </div>
              <h4 className="font-bold text-slate-200 text-sm">Charger l'Extension</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Cliquez sur <b>"Charger l'extension non empaquetée"</b>, puis sélectionnez le dossier extrait qui contient directement le fichier <code className="text-sky-400">manifest.json</code>. L'icône TIMOCOM apparaît !
              </p>
            </div>

          </div>

          <div className="bg-[#1e293b]/50 border border-slate-800 rounded-xl p-5 space-y-3">
            <h4 className="font-bold text-slate-200 text-sm flex items-center gap-2">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-sky-500 animate-pulse"></span>
              Comment l'utiliser sur TIMOCOM ?
            </h4>
            <ul className="list-decimal list-inside text-xs text-slate-400 space-y-2 leading-relaxed pl-1">
              <li>Rendez-vous sur votre tableau de bord de fret sur <a href="https://my.timocom.com" target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline inline-flex items-center gap-0.5 font-bold">my.timocom.com <ExternalLink className="h-3 w-3 inline" /></a>.</li>
              <li>Cliquez sur l'icône de l'extension TIMOCOM (en haut à droite de Chrome, à côté de la barre de recherche).</li>
              <li>Cliquez sur le bouton <b>"Démarrer l'Actualisation"</b> dans la fenêtre qui s'ouvre.</li>
              <li>L'extension parcourra automatiquement toutes les offres de votre tableau, ouvrira l'éditeur, cliquera sur <b>"Nouvelle publication"</b> pour les actualiser, et répétera cela toutes les 15 minutes (configurable dans le panneau).</li>
            </ul>
          </div>

        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-950 border-t border-slate-900 py-6 px-6 text-center text-xs text-slate-500">
        <p>TIMOCOM Offer Auto-Refresher Extension - Conçu avec soin pour optimiser votre productivité de fret.</p>
        <p className="mt-1 text-slate-600">Note : Cette extension fonctionne localement sur votre navigateur et simule des clics utilisateurs de manière sécurisée et réglable.</p>
      </footer>

    </div>
  );
}
