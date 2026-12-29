/**
 * Modèles de données pour le module Notifications de CliniTrak.
 */

/** Types de notifications générées par les différents services. */
export enum NotificationType {
  STOCK_ALERT        = 'STOCK_ALERT',
  MEETING_REMINDER   = 'MEETING_REMINDER',
  STUDY_UPDATE       = 'STUDY_UPDATE',
  ETHICS_DECISION    = 'ETHICS_DECISION',
  CTC_STATUS         = 'CTC_STATUS',
  DOCUMENT_UPLOADED  = 'DOCUMENT_UPLOADED',
  USER_INVITATION    = 'USER_INVITATION',
  SYSTEM             = 'SYSTEM',
  EXPIRY_WARNING     = 'EXPIRY_WARNING',
  // Types émis par notification-service (enum serveur)
  SUBMISSION_RECEIVED    = 'SUBMISSION_RECEIVED',
  USER_INVITED           = 'USER_INVITED',
  TASK_ASSIGNED          = 'TASK_ASSIGNED',
  ANNUAL_REPORT_DUE      = 'ANNUAL_REPORT_DUE',
  SYSTEM_ALERT           = 'SYSTEM_ALERT',
  BILLING_DRAFTS_CREATED = 'BILLING_DRAFTS_CREATED',
  BILLING_EXPORT_FAILED  = 'BILLING_EXPORT_FAILED',
  STUDY_STATUS_CHANGE    = 'STUDY_STATUS_CHANGE',
}

/** Représentation d'une notification utilisateur. */
export interface Notification {
  id: string;
  type: NotificationType;
  subject: string;
  message: string;
  read: boolean;
  createdAt: string;
  /** Lien optionnel vers la ressource concernée. */
  targetUrl?: string | null;
  /** Identifiant de la ressource liée (étude, dossier CE, etc.). */
  referenceId?: string;
}

/**
 * Cible navigable d'une notification : un chemin interne commençant par {@code /} (et pas {@code //}).
 *
 * @param url {@code targetUrl} de la notification
 * @returns le chemin à ouvrir par le routeur, ou null si la cible est absente ou externe
 */
export function navigableTarget(url: string | null | undefined): string | null {
  return url && url.startsWith('/') && !url.startsWith('//') ? url : null;
}

/** Page paginée générique retournée par le backend Spring. */
export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
}
