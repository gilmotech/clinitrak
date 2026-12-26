/** Modèles du module Facturation (billing-service). */

/** Statuts d'une facture. */
export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PAID' | 'CANCELLED';

/** Nature du document. */
export type DocumentType = 'INVOICE' | 'CREDIT_NOTE';

/** Ligne de facture renvoyée par l'API (montants calculés par le serveur). */
export interface InvoiceLine {
  position: number;
  description: string;
  quantity: number;
  unitPrice: number;
  vatRate: number;
  lineExcl: number;
  lineVat: number;
}

/** Facture renvoyée par l'API. */
export interface Invoice {
  id: string;
  invoiceNumber: string | null;
  docType: DocumentType;
  /** Pour une note de crédit : la facture corrigée. */
  creditedInvoiceId: string | null;
  status: InvoiceStatus;
  customerName: string;
  customerVat: string | null;
  customerAddress: string | null;
  studyId: string | null;
  contractId: string | null;
  currency: string;
  issueDate: string | null;
  dueDate: string | null;
  paidAt: string | null;
  overdue: boolean;
  totalExclVat: number;
  totalVat: number;
  totalInclVat: number;
  notes: string | null;
  cancelReason: string | null;
  lines: InvoiceLine[];
}

/** Ligne saisie (aucun montant calculé n'est envoyé). */
export interface InvoiceLineRequest {
  description: string;
  quantity: number;
  unitPrice: number;
  vatRate: number;
}

/** Création ou remplacement d'un brouillon. */
export interface InvoiceRequest {
  customerName: string;
  customerVat?: string | null;
  customerAddress?: string | null;
  studyId?: string | null;
  contractId?: string | null;
  currency?: string | null;
  dueDate?: string | null;
  notes?: string | null;
  lines: InvoiceLineRequest[];
}

/** Création d'une note de crédit ; sans lignes, crédit total du solde. */
export interface CreditNoteRequest {
  reason: string;
  lines?: InvoiceLineRequest[];
}

/** Génération d'une échéance depuis un contrat CTC. */
export interface InvoiceFromContractRequest {
  contractId: string;
  installments: number;
  customerName: string;
  customerVat?: string | null;
  customerAddress?: string | null;
  vatRate: number;
  dueDate?: string | null;
}

/** Coordonnées du vendeur et options d'impression (PDF). */
export interface BillingSettings {
  sellerName: string;
  sellerAddress: string;
  sellerVat: string;
  sellerIban: string | null;
  sellerBic: string | null;
  paymentTerms: string | null;
  vatExemptionNote: string | null;
  footerNote: string | null;
  structuredCommunication: boolean;
  /** Rôle prévenu par e-mail quand le job quotidien crée des brouillons d'échéances ; null = aucun e-mail. */
  draftNotificationRole: string | null;
}

/** Rôles désignables comme destinataires de l'e-mail « brouillons créés ». */
export const DRAFT_NOTIFICATION_ROLE_OPTIONS = [
  { value: '', label: 'Personne (aucun e-mail)' },
  { value: 'ROLE_CTC_COFI', label: 'Comptabilité (CTC_COFI)' },
  { value: 'ROLE_CTC_PM', label: 'Chefs de projet CTC (CTC_PM)' },
  { value: 'ROLE_ADMIN_TENANT', label: 'Administrateurs de l\'établissement' },
];

/** Colonne du catalogue d'export. */
export interface ExportColumnInfo {
  code: string;
  label: string;
  level: 'DOCUMENT' | 'LINE';
  kind: 'TEXT' | 'NUMBER' | 'DATE';
}

/** Colonne choisie dans un profil (en-tête vide = libellé du catalogue). */
export interface ExportProfileColumn {
  code: string;
  header: string | null;
}

/** Profil d'export sauvegardé. */
export interface ExportProfile {
  id?: string;
  name: string;
  description: string | null;
  format: 'csv' | 'json';
  granularity: 'LINE' | 'DOCUMENT';
  delimiter: string;
  decimalSeparator: string;
  creditNoteNegative: boolean;
  columns: ExportProfileColumn[];
}

/** Destination webhook d'un export (le jeton n'est jamais relu : seulement son existence). */
export interface ExportDestination {
  id?: string;
  name: string;
  url: string;
  headerName: string;
  hasToken?: boolean;
  hasSigningSecret?: boolean;
}

/** Corps d'enregistrement d'une destination : jeton absent = conservé, clearToken = supprimé. */
export interface ExportDestinationRequest {
  name: string;
  url: string;
  headerName: string | null;
  token: string | null;
  clearToken: boolean;
  signingSecret: string | null;
  clearSigningSecret: boolean;
}

/** Trace d'un envoi d'export. */
export interface ExportDelivery {
  id: string;
  profileName: string;
  destinationName: string;
  periodFrom: string;
  periodTo: string;
  status: 'SENT' | 'FAILED';
  httpStatus: number | null;
  bytesSent: number;
  error: string | null;
  sentBy: string | null;
  createdAt: string;
  attempts: number;
  trigger: 'MANUAL' | 'SCHEDULED';
}

/** Envoi mensuel planifié d'un profil vers une destination (mois précédent, à partir du jour indiqué). */
export interface ExportSchedule {
  id?: string;
  profileId: string;
  profileName?: string | null;
  destinationId: string;
  destinationName?: string | null;
  dayOfMonth: number;
  enabled: boolean;
  lastRunOn?: string | null;
}

/** Page Spring Data. */
export interface Page<T> {
  content: T[];
  totalElements: number;
  number: number;
  size: number;
}

/**
 * Rôles qui gèrent toute la facturation (émission, paiement, annulation, notes de crédit, PDF, export, retards, paramètres en lecture) ;
 * la pharmacie et l'éthique ne gèrent que leurs brouillons. Aligné sur les @PreAuthorize de billing-service.
 */
export const BILLING_MANAGER_ROLES: string[] = [
  'ROLE_CTC_MANAGER', 'ROLE_CTC_COORDINATOR', 'ROLE_CTC_COFI', 'ROLE_CTC_PM', 'ROLE_ADMIN_TENANT', 'ROLE_SUPER_ADMIN',
];

/** Libellés français des statuts. */
export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  DRAFT: 'Brouillon',
  ISSUED: 'Émise',
  PAID: 'Payée',
  CANCELLED: 'Annulée',
};

/** Couleurs PrimeNG des statuts. */
export const INVOICE_STATUS_SEVERITY: Record<InvoiceStatus, 'secondary' | 'info' | 'success' | 'danger'> = {
  DRAFT: 'secondary',
  ISSUED: 'info',
  PAID: 'success',
  CANCELLED: 'danger',
};

/** Options du filtre de statut. */
export const INVOICE_STATUS_OPTIONS: { label: string; value: InvoiceStatus | null }[] = [
  { label: 'Tous les statuts', value: null },
  ...(Object.keys(INVOICE_STATUS_LABEL) as InvoiceStatus[]).map(s => ({ label: INVOICE_STATUS_LABEL[s], value: s })),
];
