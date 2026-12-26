import { SystemRole } from '../../core/models/user.model';

/**
 * Rôles autorisés par le serveur sur {@code /api/v1/exchange/internal/**} : les rôles destinataires configurables des entités
 * (files par entité) et les rôles de gestion. Chacun ne voit que sa file et ses attributions. ADMIN_TENANT n'a accès qu'à
 * l'administration des entités et aux champs configurables, pas au traitement.
 */
export const EXCHANGE_STAFF_ROLES: SystemRole[] = [
  SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.CE_MEMBER, SystemRole.SUPER_ADMIN,
  SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR,
  SystemRole.PHARMACIST, SystemRole.CTC_COFI, SystemRole.CTC_DESK, SystemRole.CTC_CRA, SystemRole.CTC_PM, SystemRole.INVESTIGATOR,
];

/** Rôles qui prennent en charge, changent le statut, écrivent et lient une étude après acceptation (tout rôle de file). */
export const EXCHANGE_PROCESSING_ROLES: SystemRole[] = EXCHANGE_STAFF_ROLES;

/** Rôles qui attribuent une demande à un utilisateur interne ou la transmettent (PUT /requests/{id}/assignee). */
export const EXCHANGE_ASSIGN_ROLES: SystemRole[] = [SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.SUPER_ADMIN];

/** Rôles proposés dans « Attribuer à… » (personnel de file ; le super administrateur n'est jamais proposé). */
export const EXCHANGE_ASSIGNEE_ROLES: SystemRole[] = EXCHANGE_STAFF_ROLES.filter(r => r !== SystemRole.SUPER_ADMIN);

/** Rôles du comité d'éthique : destinataires d'une transmission. */
export const EXCHANGE_COMMITTEE_ROLES: SystemRole[] = [SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR];

/** Rôles qui rendent un avis officiel : tout rôle de file hors responsables CTC, plus le super administrateur. */
export const EXCHANGE_OPINION_AUTHOR_ROLES: SystemRole[] =
  EXCHANGE_STAFF_ROLES.filter(r => r !== SystemRole.CTC_MANAGER && r !== SystemRole.CTC_COORDINATOR);

/** Rôles qui lisent les avis. */
export const EXCHANGE_OPINION_READER_ROLES: SystemRole[] = EXCHANGE_STAFF_ROLES;

/** Rôles qui transmettent une demande au comité d'éthique. */
export const EXCHANGE_FORWARD_ROLES: SystemRole[] = EXCHANGE_ASSIGN_ROLES;

/** Rôles qui créent une étude depuis une demande acceptée (CTC uniquement). */
export const EXCHANGE_CREATE_STUDY_ROLES: SystemRole[] = [
  SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.CTC_PM, SystemRole.CTC_CRA, SystemRole.SUPER_ADMIN,
];
