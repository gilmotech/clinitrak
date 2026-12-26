import { SystemRole } from '../../core/models/user.model';

/**
 * Rôles autorisés par le serveur sur {@code /api/v1/exchange/internal/**} : traitement complet (CTC_MANAGER, CTC_COORDINATOR,
 * CE_MEMBER, SUPER_ADMIN) et accès restreint du comité d'éthique (CE_SECRETARY, CE_COORDINATOR).
 * Ne pas élargir côté écran : l'ADMIN_TENANT n'a accès qu'aux champs configurables, pas au traitement.
 */
export const EXCHANGE_STAFF_ROLES: SystemRole[] = [
  SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.CE_MEMBER, SystemRole.SUPER_ADMIN,
  SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR,
];

/** Rôles qui changent le statut et lient une étude (les autres rôles du comité lisent et écrivent dans la messagerie seulement). */
export const EXCHANGE_PROCESSING_ROLES: SystemRole[] = [
  SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.CE_MEMBER, SystemRole.SUPER_ADMIN,
];

/** Rôles qui attribuent une demande à un utilisateur interne (PUT /requests/{id}/assignee). */
export const EXCHANGE_ASSIGN_ROLES: SystemRole[] = [SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.SUPER_ADMIN];

/** Rôles proposés dans « Attribuer à… » (personnel pertinent ; le super administrateur n'est jamais proposé). */
export const EXCHANGE_ASSIGNEE_ROLES: SystemRole[] = [
  SystemRole.CTC_COORDINATOR, SystemRole.CTC_MANAGER, SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR,
];

/** Rôles du comité d'éthique : destinataires d'une transmission et auteurs d'avis (avec SUPER_ADMIN pour les avis). */
export const EXCHANGE_COMMITTEE_ROLES: SystemRole[] = [SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR];

/** Rôles qui rendent un avis officiel. */
export const EXCHANGE_OPINION_AUTHOR_ROLES: SystemRole[] = [SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR, SystemRole.SUPER_ADMIN];

/** Rôles qui lisent les avis. */
export const EXCHANGE_OPINION_READER_ROLES: SystemRole[] = [
  SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.SUPER_ADMIN, SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR,
];

/** Rôles qui transmettent une demande au comité d'éthique. */
export const EXCHANGE_FORWARD_ROLES: SystemRole[] = [SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR];
