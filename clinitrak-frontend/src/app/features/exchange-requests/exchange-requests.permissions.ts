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

/** Rôles proposés dans « Attribuer à… » (personnel de file ; le super administrateur n'est jamais proposé). */
export const EXCHANGE_ASSIGNEE_ROLES: SystemRole[] = EXCHANGE_STAFF_ROLES.filter(r => r !== SystemRole.SUPER_ADMIN);

/** Rôles du comité d'éthique : destinataires d'une transmission. */
export const EXCHANGE_COMMITTEE_ROLES: SystemRole[] = [SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR];

/** Rôles qui lisent les avis (route et section ; les droits d'action viennent des booléens du serveur). */
export const EXCHANGE_OPINION_READER_ROLES: SystemRole[] = EXCHANGE_STAFF_ROLES;

/** Rôles qui créent une étude depuis une demande acceptée (CTC uniquement). */
export const EXCHANGE_CREATE_STUDY_ROLES: SystemRole[] = [
  SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.CTC_PM, SystemRole.CTC_CRA, SystemRole.SUPER_ADMIN,
];

/**
 * Rôles autorisés par exchange-service (`SecurityConfig`) à lire l'API générique des champs configurables
 * (`/exchange/field-definitions`, `/exchange/custom-values`). Les autres rôles du personnel (CE_SECRETARY, CE_COORDINATOR...)
 * reçoivent un 401 qui fermerait leur session : le panneau n'est pas monté pour eux.
 */
export const EXCHANGE_CUSTOM_FIELDS_ROLES: SystemRole[] = [
  SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.SUPER_ADMIN, SystemRole.CE_MEMBER, SystemRole.ADMIN_TENANT,
];
