/**
 * Modèles de données du domaine CTC (Clinical Trial Center).
 *
 * <p>Contient les enums, interfaces, mappings de variantes de badge et options
 * de dropdowns utilisés dans l'ensemble du module CTC.
 */

// ─────────────────────────────────────────────────────────────
// Enums
// ─────────────────────────────────────────────────────────────

/** Type de guichet CTC. */
export enum DeskType { ACADEMIC = 'ACADEMIC', COMMERCIAL = 'COMMERCIAL' }

/** Type de demande guichet. */
export enum RequestType {
  NEW_STUDY  = 'NEW_STUDY',
  AMENDMENT  = 'AMENDMENT',
  EXTENSION  = 'EXTENSION',
  CLOSURE    = 'CLOSURE',
}

/** Statut d'une demande guichet. */
export enum RequestStatus {
  PENDING     = 'PENDING',
  ASSIGNED    = 'ASSIGNED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED   = 'COMPLETED',
  REJECTED    = 'REJECTED',
}

/** Niveau de priorité. */
export enum Priority {
  LOW    = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH   = 'HIGH',
  URGENT = 'URGENT',
}

/** Type de visite de monitoring. */
export enum VisitType {
  INITIATION = 'INITIATION',
  ROUTINE    = 'ROUTINE',
  CLOSE_OUT  = 'CLOSE_OUT',
}

/** Statut d'une visite de monitoring. */
export enum VisitStatus {
  PLANNED   = 'PLANNED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

/** Type de contrat financier. */
export enum ContractType {
  CONVENTION = 'CONVENTION',
  AMENDMENT  = 'AMENDMENT',
  SPONSOR    = 'SPONSOR',
}

/** Statut d'un contrat financier. */
export enum ContractStatus {
  DRAFT     = 'DRAFT',
  ACTIVE    = 'ACTIVE',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

/** Devise. */
export enum Currency { EUR = 'EUR', USD = 'USD', GBP = 'GBP' }

/** Type d'analyse statistique. */
export enum AnalysisType {
  DESCRIPTIVE  = 'DESCRIPTIVE',
  INFERENTIAL  = 'INFERENTIAL',
  SURVIVAL     = 'SURVIVAL',
  LONGITUDINAL = 'LONGITUDINAL',
}

/** Statut d'une demande statistique. */
export enum StatisticsStatus {
  PENDING     = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  DELIVERED   = 'DELIVERED',
  CANCELLED   = 'CANCELLED',
}

/** Type d'événement qualité. */
export enum EventType {
  DEVIATION = 'DEVIATION',
  SAE       = 'SAE',
  CAPA      = 'CAPA',
  AUDIT     = 'AUDIT',
}

/** Sévérité d'un événement qualité. */
export enum Severity {
  LOW      = 'LOW',
  MEDIUM   = 'MEDIUM',
  HIGH     = 'HIGH',
  CRITICAL = 'CRITICAL',
}

/** Statut d'un événement qualité. */
export enum EventStatus {
  OPEN        = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  CLOSED      = 'CLOSED',
  CANCELLED   = 'CANCELLED',
}

/** Statut réglementaire d'une étude promoteur. */
export enum RegulatoryStatus {
  IN_PREPARATION = 'IN_PREPARATION',
  SUBMITTED      = 'SUBMITTED',
  APPROVED       = 'APPROVED',
  ONGOING        = 'ONGOING',
  COMPLETED      = 'COMPLETED',
}

// ─────────────────────────────────────────────────────────────
// Interfaces
// ─────────────────────────────────────────────────────────────

/** Demande guichet CTC. */
export interface TrialDeskRequest {
  id: string;
  studyId: string;
  deskType: DeskType;
  deskTypeLabel: string;
  requestDate: string;
  requestorName: string;
  requestorEmail: string;
  requestorOrganization: string;
  requestType: RequestType;
  requestTypeLabel: string;
  status: RequestStatus;
  statusLabel: string;
  assignedTo?: string;
  priority: Priority;
  priorityLabel: string;
  deadline?: string;
  notes?: string;
  createdAt: string;
}

/** Visite de monitoring d'une étude. */
export interface MonitoringVisit {
  id: string;
  studyId: string;
  visitDate: string;
  visitType: VisitType;
  visitTypeLabel: string;
  monitorName: string;
  findings?: string;
  correctionDeadline?: string;
  status: VisitStatus;
  statusLabel: string;
  report?: string;
  createdAt: string;
}

/** Contrat financier associé à une étude. */
export interface FinancialContract {
  id: string;
  studyId: string;
  contractType: ContractType;
  contractTypeLabel: string;
  contractDate: string;
  amount: number;
  currency: Currency;
  currencyLabel: string;
  billingSchedule?: string;
  paymentTerms?: string;
  status: ContractStatus;
  statusLabel: string;
  createdAt: string;
  /** Plan de facturation (absent ou vide tant qu'il n'est pas saisi). */
  billingCustomerName?: string;
  billingCustomerVat?: string;
  billingCustomerAddress?: string;
  billingVatRate?: number;
  installments?: ContractInstallment[];
}

/** Échéance datée d'un contrat. */
export interface ContractInstallment {
  position?: number;
  label?: string;
  dueDate: string;
  amount: number;
}

/** Plan de facturation d'un contrat en brouillon (somme des échéances = montant du contrat). */
export interface BillingPlanRequest {
  customerName: string;
  customerVat?: string;
  customerAddress?: string;
  vatRate: number;
  installments: ContractInstallment[];
}

/** Avenant au plan d'un contrat actif : plan complet ; les échéances déjà facturées gardent leur rang, date et montant. */
export interface PlanAmendmentRequest extends BillingPlanRequest {
  /** Nouveau montant HT du contrat (absent = inchangé). */
  contractAmount?: number;
  /** Motif de l'avenant. */
  reason: string;
}

/** Demande d'analyse statistique. */
export interface StatisticsRequest {
  id: string;
  studyId: string;
  requestDate: string;
  requestorName: string;
  deadline: string;
  analysisType: AnalysisType;
  analysisTypeLabel: string;
  dataFormat: string;
  dataFormatLabel: string;
  status: StatisticsStatus;
  statusLabel: string;
  deliveredDate?: string;
  createdAt: string;
}

/** Étude dont le CUSL est promoteur. */
export interface SponsorStudy {
  /** Valeurs des champs configurables (clé du champ → valeur ; null = supprimée). */
  customFields?: Record<string, unknown> | null;
  id: string;
  studyId: string;
  projectManagerId?: string;
  craIds: string[];
  budgetTotal?: number;
  budgetSpent?: number;
  milestones?: string;
  regulatoryStatus: RegulatoryStatus;
  regulatoryStatusLabel: string;
  createdAt: string;
}

/** Événement qualité (déviation, EIG, CAPA, audit). */
export interface QualityEvent {
  id: string;
  studyId: string;
  eventType: EventType;
  eventTypeLabel: string;
  eventDate: string;
  severity: Severity;
  severityLabel: string;
  description: string;
  rootCause?: string;
  correctiveAction?: string;
  status: EventStatus;
  statusLabel: string;
  closureDate?: string;
  createdAt: string;
}

/** Données agrégées du tableau de bord CTC. */
export interface CTCDashboard {
  totalDeskRequests: number;
  pendingRequests: number;
  plannedVisits: number;
  openQualityEvents: number;
  criticalEvents: number;
  activeContracts: number;
  pendingStatistics: number;
  sponsorStudies: number;
  recentRequests: TrialDeskRequest[];
}

/** Événement individuel d'une timeline d'étude. */
export interface TimelineEvent {
  studyId: string;
  eventType: string;
  title: string;
  description?: string;
  eventDate: string;
  severity?: string;
}

/** Timeline complète d'une étude. */
export interface StudyTimeline {
  studyId: string;
  events: TimelineEvent[];
}

// ─────────────────────────────────────────────────────────────
// Variantes de badge (gds-badge)
// ─────────────────────────────────────────────────────────────

/** Type variante de badge. */
export type BadgeSeverity = 'neutral' | 'brand' | 'info' | 'success' | 'warning' | 'danger';

/** Mapping statut demande → variante de badge. */
export const REQUEST_STATUS_SEVERITY: Record<RequestStatus, BadgeSeverity> = {
  [RequestStatus.PENDING]:     'warning',
  [RequestStatus.ASSIGNED]:    'info',
  [RequestStatus.IN_PROGRESS]: 'info',
  [RequestStatus.COMPLETED]:   'success',
  [RequestStatus.REJECTED]:    'danger',
};

/** Mapping priorité → variante de badge. */
export const PRIORITY_SEVERITY: Record<Priority, BadgeSeverity> = {
  [Priority.LOW]:    'neutral',
  [Priority.MEDIUM]: 'info',
  [Priority.HIGH]:   'warning',
  [Priority.URGENT]: 'danger',
};

/**
 * Mapping sévérité événement qualité → couleur CSS (jeton du thème, s'adapte au mode sombre).
 * Utilisable directement dans `[style.color]` / `[style.background-color]`.
 */
export const SEVERITY_COLOR: Record<Severity, string> = {
  [Severity.LOW]:      'var(--color-severity-mild)',
  [Severity.MEDIUM]:   'var(--color-severity-moderate)',
  [Severity.HIGH]:     'var(--color-severity-severe)',
  [Severity.CRITICAL]: 'var(--color-severity-critical)',
};

/** Niveau de gravité clinique du design system (`gds-severity`) pour chaque sévérité. */
export const SEVERITY_LEVEL: Record<Severity, 'mild' | 'moderate' | 'severe' | 'critical'> = {
  [Severity.LOW]:      'mild',
  [Severity.MEDIUM]:   'moderate',
  [Severity.HIGH]:    'severe',
  [Severity.CRITICAL]: 'critical',
};

/** Libellé français de chaque sévérité. */
export const SEVERITY_LABEL: Record<Severity, string> = {
  [Severity.LOW]:      'Basse',
  [Severity.MEDIUM]:   'Moyenne',
  [Severity.HIGH]:     'Haute',
  [Severity.CRITICAL]: 'Critique',
};

/** Mapping statut événement qualité → variante de badge. */
export const EVENT_STATUS_SEVERITY: Record<EventStatus, BadgeSeverity> = {
  [EventStatus.OPEN]:        'danger',
  [EventStatus.IN_PROGRESS]: 'warning',
  [EventStatus.CLOSED]:      'success',
  [EventStatus.CANCELLED]:   'neutral',
};

/** Mapping statut contrat → variante de badge. */
export const CONTRACT_STATUS_SEVERITY: Record<ContractStatus, BadgeSeverity> = {
  [ContractStatus.DRAFT]:     'neutral',
  [ContractStatus.ACTIVE]:    'success',
  [ContractStatus.COMPLETED]: 'info',
  [ContractStatus.CANCELLED]: 'danger',
};

/** Mapping statut réglementaire → variante de badge. */
export const REGULATORY_STATUS_SEVERITY: Record<RegulatoryStatus, BadgeSeverity> = {
  [RegulatoryStatus.IN_PREPARATION]: 'neutral',
  [RegulatoryStatus.SUBMITTED]:      'info',
  [RegulatoryStatus.APPROVED]:       'success',
  [RegulatoryStatus.ONGOING]:        'success',
  [RegulatoryStatus.COMPLETED]:      'neutral',
};

/** Mapping statut visite → variante de badge. */
export const VISIT_STATUS_SEVERITY: Record<VisitStatus, BadgeSeverity> = {
  [VisitStatus.PLANNED]:   'info',
  [VisitStatus.COMPLETED]: 'success',
  [VisitStatus.CANCELLED]: 'neutral',
};

/** Mapping statut statistique → variante de badge. */
export const STATISTICS_STATUS_SEVERITY: Record<StatisticsStatus, BadgeSeverity> = {
  [StatisticsStatus.PENDING]:     'warning',
  [StatisticsStatus.IN_PROGRESS]: 'info',
  [StatisticsStatus.DELIVERED]:   'success',
  [StatisticsStatus.CANCELLED]:   'neutral',
};

// ─────────────────────────────────────────────────────────────
// Options de dropdowns
// ─────────────────────────────────────────────────────────────

/** Options pour le type de guichet. */
export const DESK_TYPE_OPTIONS = Object.values(DeskType).map(v => ({
  label: v === DeskType.ACADEMIC ? 'Académique' : 'Commercial',
  value: v,
}));

/** Options pour le type de demande. */
export const REQUEST_TYPE_OPTIONS = [
  { label: 'Nouvelle étude', value: RequestType.NEW_STUDY },
  { label: 'Amendement',     value: RequestType.AMENDMENT },
  { label: 'Extension',      value: RequestType.EXTENSION },
  { label: 'Clôture',        value: RequestType.CLOSURE },
];

/** Options pour la priorité. */
export const PRIORITY_OPTIONS = [
  { label: 'Basse',  value: Priority.LOW },
  { label: 'Moyenne', value: Priority.MEDIUM },
  { label: 'Haute',  value: Priority.HIGH },
  { label: 'Urgent', value: Priority.URGENT },
];

/** Options pour le type de visite. */
export const VISIT_TYPE_OPTIONS = [
  { label: 'Initiation', value: VisitType.INITIATION },
  { label: 'Routine',    value: VisitType.ROUTINE },
  { label: 'Clôture',    value: VisitType.CLOSE_OUT },
];

/** Options pour le type d'événement qualité. */
export const EVENT_TYPE_OPTIONS = [
  { label: 'Déviation', value: EventType.DEVIATION },
  { label: 'EIG',       value: EventType.SAE },
  { label: 'CAPA',      value: EventType.CAPA },
  { label: 'Audit',     value: EventType.AUDIT },
];

/** Options pour le type d'analyse statistique. */
export const ANALYSIS_TYPE_OPTIONS = [
  { label: 'Descriptive',   value: AnalysisType.DESCRIPTIVE },
  { label: 'Inférentielle', value: AnalysisType.INFERENTIAL },
  { label: 'Survie',        value: AnalysisType.SURVIVAL },
  { label: 'Longitudinale', value: AnalysisType.LONGITUDINAL },
];

/** Options pour le statut de demande. */
export const REQUEST_STATUS_OPTIONS = [
  { label: 'En attente',   value: RequestStatus.PENDING },
  { label: 'Assignée',     value: RequestStatus.ASSIGNED },
  { label: 'En cours',     value: RequestStatus.IN_PROGRESS },
  { label: 'Terminée',     value: RequestStatus.COMPLETED },
  { label: 'Rejetée',      value: RequestStatus.REJECTED },
];

/** Options pour le type de contrat. */
export const CONTRACT_TYPE_OPTIONS = [
  { label: 'Convention', value: ContractType.CONVENTION },
  { label: 'Amendement', value: ContractType.AMENDMENT },
  { label: 'Promoteur',  value: ContractType.SPONSOR },
];

/** Options pour la sévérité. */
export const SEVERITY_OPTIONS = [
  { label: 'Basse',     value: Severity.LOW },
  { label: 'Moyenne',   value: Severity.MEDIUM },
  { label: 'Haute',     value: Severity.HIGH },
  { label: 'Critique',  value: Severity.CRITICAL },
];
