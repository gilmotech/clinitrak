import * as fs from 'fs';
import * as path from 'path';

/**
 * État partagé entre les fichiers de test d'une même exécution (les scénarios s'enchaînent : l'étude créée par
 * le scénario A sert au comité, au contrat, etc.). Stocké dans `.state/run.json`, réinitialisé par `global-setup.ts`.
 * Chaque effet de bord est enregistré dès qu'il a eu lieu, pour que les tests suivants puissent continuer
 * même si une étape ultérieure du test courant échoue.
 */
export interface StudyRef {
  id: string;
  number?: string;
  title: string;
}

export interface RunState {
  /** Suffixe unique de l'exécution (donnée relançable, jamais de collision). */
  runId: string;
  /** Champs personnalisés créés par le scénario D (à désactiver en fin d'exécution). */
  fields?: {
    studyKey?: string;
    studyLabel?: string;
    sensitiveKey?: string;
    sensitiveLabel?: string;
    invoiceKey?: string;
    invoiceLabel?: string;
    created: { objectType: string; id: string }[];
  };
  portal?: {
    email: string;
    password: string;
    requestId?: string;
    requestTitle?: string;
  };
  portalStudy?: StudyRef;
  /** Scénario H : demande du portail prise en charge par CTC_COORDINATOR, attribuée à CE_SECRETARY, puis étude, contrat et facture. */
  coordination?: {
    requestId: string;
    title: string;
    assigneeId?: string;
    study?: StudyRef;
    contractId?: string;
    invoiceId?: string;
  };
  /** Scénario I : demande CTC prise en charge par CTC_MANAGER, transmise au CE, avis, acceptation, étude liée. */
  circuitCe?: { requestId: string; title: string; opinionComment?: string; forwardedAt?: number; study?: StudyRef };
  /** Scénario J : demande adressée directement au comité d'éthique. */
  directCe?: { requestId: string; title: string; opinionComment?: string; submittedAt: number; study?: StudyRef };
  /** Scénario K : entité créée par l'administrateur (à désactiver en fin d'exécution) et demandes déposées. */
  entities?: { code: string; label: string; id?: string; requestId?: string; title?: string; pharmacyRequestId?: string; billingRequestId?: string; pharmacyTitle?: string; billingTitle?: string; deactivated?: boolean };
  internalStudy?: StudyRef;
  /** Étude qui sert de point de départ au comité, au contrat, à la pharmacie. */
  flowStudy?: StudyRef;
  review?: { id: string; ethicsNumber: string };
  contract?: { id: string; studyId: string; customer: string; amount: number };
  invoice?: { id: string; number?: string; customer: string };
  drug?: { id: string; name: string; studyId: string };
}

const DIR = path.resolve(__dirname, '..', '.state');
const FILE = path.join(DIR, 'run.json');

/** Crée un état neuf pour l'exécution (appelé par le global setup). */
export function resetState(): RunState {
  fs.mkdirSync(DIR, { recursive: true });
  if (process.env['E2E_KEEP_STATE'] === '1' && fs.existsSync(FILE)) {
    return JSON.parse(fs.readFileSync(FILE, 'utf8')) as RunState;
  }
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(2, 12); // aammjjhhmm
  const state: RunState = { runId: `${stamp}${Math.random().toString(36).slice(2, 5)}` };
  fs.writeFileSync(FILE, JSON.stringify(state, null, 2));
  return state;
}

/** Lit l'état courant. */
export function loadState(): RunState {
  if (!fs.existsSync(FILE)) {
    return resetState();
  }
  return JSON.parse(fs.readFileSync(FILE, 'utf8')) as RunState;
}

/** Fusionne des clés de premier niveau dans l'état et l'écrit. */
export function saveState(patch: Partial<RunState>): RunState {
  const next = { ...loadState(), ...patch };
  fs.writeFileSync(FILE, JSON.stringify(next, null, 2));
  return next;
}

/** Identifiant de l'exécution. */
export const runId = (): string => loadState().runId;

/** Nom unique pour cette exécution : `Étude E2E 2612251030abc`. */
export const uniq = (prefix: string): string => `${prefix} ${runId()}`;

/** Clé technique de champ valide (`^[a-z][a-z0-9_]{1,49}$`) propre à l'exécution. */
export const fieldKey = (prefix: string): string => `e2e_${prefix}_${runId()}`.toLowerCase().slice(0, 50);

/** Exige une donnée d'un scénario précédent, avec un message qui dit quoi lancer. */
export function need<T>(value: T | undefined, what: string, producer: string): T {
  if (value === undefined || value === null) {
    throw new Error(
      `Prérequis manquant : ${what}. Il est produit par ${producer}. Lancez toute la suite dans l'ordre (npx playwright test), ` +
      `ou rejouez ce scénario d'abord puis le suivant avec E2E_KEEP_STATE=1 pour conserver les données de l'exécution précédente.`);
  }
  return value;
}
