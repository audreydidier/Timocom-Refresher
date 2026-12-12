export interface FreightOffer {
  id: string;
  selected: boolean;
  dateDep: string;
  origPays: string;
  origCp: string;
  origVille: string;
  dateLiv: string;
  destPays: string;
  destCp: string;
  destVille: string;
  km: number;
  ratio: string;
  longueur: string;
  poids: string;
  carrosserie: string;
  equipement: string;
  contact: string;
  status: 'idle' | 'updating' | 'updated' | 'error';
  lastUpdated?: string;
}

export interface ExtensionFile {
  name: string;
  path: string;
  content: string;
  language: string;
  description: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'click' | 'wait';
  message: string;
}
