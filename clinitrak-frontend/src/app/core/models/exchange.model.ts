/**
 * Modèles de données du module Exchange (portail externe public).
 */

/** Rôles disponibles pour les utilisateurs externes du portail Exchange. */
export enum ExternalUserRole {
  COMPANY      = 'COMPANY',
  INVESTIGATOR = 'INVESTIGATOR',
  CE_REQUESTOR = 'CE_REQUESTOR',
}

/** Module interne cible d'une demande Exchange. */
export enum TargetModule {
  CE  = 'CE',
  CTC = 'CTC',
}

/** Type de demande Exchange. */
export enum ExchangeRequestType {
  NEW_STUDY   = 'NEW_STUDY',
  AMENDMENT   = 'AMENDMENT',
  EXTENSION   = 'EXTENSION',
  INFORMATION = 'INFORMATION',
}

/** Statut du cycle de vie d'une demande Exchange. */
export enum ExchangeStatus {
  DRAFT        = 'DRAFT',
  SUBMITTED    = 'SUBMITTED',
  UNDER_REVIEW = 'UNDER_REVIEW',
  ACCEPTED     = 'ACCEPTED',
  REJECTED     = 'REJECTED',
  MORE_INFO    = 'MORE_INFO',
}

/** Origine de l'émetteur d'un message Exchange. */
export enum SenderType {
  INTERNAL = 'INTERNAL',
  EXTERNAL = 'EXTERNAL',
}

/** Utilisateur externe enregistré sur le portail Exchange. */
export interface ExternalUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  organization?: string;
  role: ExternalUserRole;
  roleLabel: string;
  verifiedEmail: boolean;
  createdAt: string;
}

/** Demande soumise par un utilisateur externe via le portail Exchange. */
export interface ExchangeRequest {
  id: string;
  externalUserId: string;
  externalUserName: string;
  targetModule: TargetModule;
  targetModuleLabel: string;
  requestType: ExchangeRequestType;
  requestTypeLabel: string;
  title: string;
  description?: string;
  submissionDate?: string;
  status: ExchangeStatus;
  statusLabel: string;
  internalStudyId?: string;
  /** Propriétaire interne (UUID) ; toujours null dans la vue externe du portail. */
  assignedTo?: string | null;
  /** Nom du propriétaire au moment de l'attribution (instantané). */
  assignedToName?: string | null;
  /** Entité destinataire (code) et son libellé, non modifiables. */
  destination?: string | null;
  destinationLabel?: string | null;
  /** Auteur de l'attribution (vue du personnel). */
  assignedBy?: string | null;
  assignedByName?: string | null;
  /** Dernier avis officiel du comité d'éthique (vue du personnel seulement ; jamais dans la vue externe). */
  latestOpinionVerdict?: OpinionVerdict | null;
  opinionsCount?: number;
  /** Vrai si le comité a rendu un avis (seule information visible du demandeur, sans verdict ni texte). */
  committeeOpinionReceived?: boolean;
  /** Droits de l'appelant sur cette demande, calculés par le serveur (toujours faux en vue externe). */
  canProcess?: boolean;
  canOpine?: boolean;
  canAssign?: boolean;
  documents: ExchangeDocument[];
  /** Champs configurables visibles pour le rôle externe de l'appelant (clé du champ → valeur). */
  customFields?: Record<string, unknown>;
  createdAt: string;
}

/** Entité à contacter proposée par le portail (GET /exchange/destinations). */
export interface ExchangeDestination {
  code: string;
  label: string;
  description?: string | null;
}

/** Code de l'entité par défaut (CTC) et du comité d'éthique. */
export const DESTINATION_CTC = 'CTC';
export const DESTINATION_ETHICS_COMMITTEE = 'ETHICS_COMMITTEE';

/**
 * Module cible attendu par l'API pour une entité : 'CE' pour le comité d'éthique, sinon 'CTC'.
 *
 * @param destinationCode code de l'entité
 * @returns la valeur de `targetModule`
 */
export function targetModuleForDestination(destinationCode: string): TargetModule {
  return destinationCode === DESTINATION_ETHICS_COMMITTEE ? TargetModule.CE : TargetModule.CTC;
}

/** Entité configurable vue par l'administration. */
export interface ExchangeDestinationAdmin extends ExchangeDestination {
  id: string;
  recipientRoles: string[];
  active: boolean;
  sortOrder: number;
}

/** Corps de création d'une entité (le code est immuable ensuite). */
export interface ExchangeDestinationCreate {
  code: string;
  label: string;
  description?: string;
  recipientRoles: string[];
  sortOrder?: number;
  active?: boolean;
}

/** Corps de modification d'une entité. */
export type ExchangeDestinationUpdate = Omit<ExchangeDestinationCreate, 'code'> & { sortOrder: number; active: boolean };

/** Verdict d'un avis officiel du comité d'éthique. */
export type OpinionVerdict = 'FAVORABLE' | 'UNFAVORABLE' | 'COMPLEMENT_REQUIRED';

/** Libellés français des verdicts. */
export const OPINION_VERDICT_LABEL: Record<OpinionVerdict, string> = {
  FAVORABLE: 'Favorable',
  UNFAVORABLE: 'Défavorable',
  COMPLEMENT_REQUIRED: 'Complément requis',
};

/** Verdicts proposés dans le formulaire, dans l'ordre d'affichage. */
export const OPINION_VERDICTS: OpinionVerdict[] = ['FAVORABLE', 'UNFAVORABLE', 'COMPLEMENT_REQUIRED'];

/** Longueur maximale du commentaire d'un avis. */
export const OPINION_COMMENT_MAX = 4000;

/** Avis officiel rendu par le comité d'éthique sur une demande. */
export interface ExchangeOpinion {
  id: string;
  authorName: string;
  verdict: OpinionVerdict;
  comment: string;
  createdAt: string;
}

/** Utilisateur interne attribuable (GET /api/v1/users/assignable) ; `role` est préfixé `ROLE_`. */
export interface AssignableUser {
  id: string;
  displayName: string;
  role: string;
}

/** Document joint à une demande Exchange. */
export interface ExchangeDocument {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
}

/** Message échangé dans le fil de discussion d'une demande Exchange. */
export interface ExchangeMessage {
  id: string;
  requestId: string;
  senderId: string;
  senderType: SenderType;
  senderTypeLabel: string;
  content: string;
  attachmentPath?: string;
  sentAt: string;
  readAt?: string;
}

/** Réponse de l'API lors d'un login Exchange réussi. */
export interface ExchangeLoginResponse {
  accessToken: string;
  tokenType: string;
  user: ExternalUser;
}

/** Libellés français des statuts d'une demande (vue du personnel). */
export const EXCHANGE_STATUS_LABELS: Record<ExchangeStatus, string> = {
  [ExchangeStatus.DRAFT]:        'Brouillon',
  [ExchangeStatus.SUBMITTED]:    'Soumise',
  [ExchangeStatus.UNDER_REVIEW]: 'En cours d\'examen',
  [ExchangeStatus.ACCEPTED]:     'Acceptée',
  [ExchangeStatus.REJECTED]:     'Rejetée',
  [ExchangeStatus.MORE_INFO]:    'Informations demandées',
};

/**
 * Transitions de statut que le personnel peut demander (miroir de {@code INTERNAL_TRANSITIONS} d'exchange-service ; le
 * serveur reste juge et répond 409 sinon). DRAFT, ACCEPTED et REJECTED n'ont aucune transition sortante.
 */
export const EXCHANGE_INTERNAL_TRANSITIONS: Record<ExchangeStatus, ExchangeStatus[]> = {
  [ExchangeStatus.DRAFT]:        [],
  [ExchangeStatus.SUBMITTED]:    [ExchangeStatus.UNDER_REVIEW, ExchangeStatus.MORE_INFO, ExchangeStatus.REJECTED],
  [ExchangeStatus.UNDER_REVIEW]: [ExchangeStatus.ACCEPTED, ExchangeStatus.MORE_INFO, ExchangeStatus.REJECTED],
  [ExchangeStatus.MORE_INFO]:    [ExchangeStatus.UNDER_REVIEW, ExchangeStatus.REJECTED],
  [ExchangeStatus.ACCEPTED]:     [],
  [ExchangeStatus.REJECTED]:     [],
};

/** Statuts dans lesquels la messagerie est ouverte (le serveur répond 409 pour un brouillon ou une demande clôturée). */
export const EXCHANGE_MESSAGING_OPEN: ExchangeStatus[] =
  [ExchangeStatus.SUBMITTED, ExchangeStatus.UNDER_REVIEW, ExchangeStatus.MORE_INFO];

/** Type sévérité PrimeNG Tag. */
export type PrimeNGSeverity = 'success' | 'info' | 'secondary' | 'contrast' | 'warning' | 'danger' | undefined;

/** Severité PrimeNG par statut Exchange (pour p-tag). */
export const EXCHANGE_STATUS_SEVERITY: Record<ExchangeStatus, PrimeNGSeverity> = {
  [ExchangeStatus.DRAFT]:        'secondary',
  [ExchangeStatus.SUBMITTED]:    'info',
  [ExchangeStatus.UNDER_REVIEW]: 'warning',
  [ExchangeStatus.ACCEPTED]:     'success',
  [ExchangeStatus.REJECTED]:     'danger',
  [ExchangeStatus.MORE_INFO]:    'warning',
};

/** Options de sélection pour le module cible. */
export const TARGET_MODULE_OPTIONS = [
  { label: 'Comité d\'Éthique (CE)', value: TargetModule.CE },
  { label: 'Centre de Thérapie Cellulaire (CTC)', value: TargetModule.CTC },
];

/** Options de sélection pour le type de demande. */
export const REQUEST_TYPE_OPTIONS = [
  { label: 'Nouvelle étude',         value: ExchangeRequestType.NEW_STUDY },
  { label: 'Amendement',             value: ExchangeRequestType.AMENDMENT },
  { label: 'Extension',              value: ExchangeRequestType.EXTENSION },
  { label: 'Demande d\'information', value: ExchangeRequestType.INFORMATION },
];

/** Options de sélection pour le rôle de l'utilisateur externe. */
export const EXTERNAL_ROLE_OPTIONS = [
  { label: 'Firme pharmaceutique', value: ExternalUserRole.COMPANY },
  { label: 'Investigateur',        value: ExternalUserRole.INVESTIGATOR },
  { label: 'Demandeur CE',         value: ExternalUserRole.CE_REQUESTOR },
];
