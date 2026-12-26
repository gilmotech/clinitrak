import { SystemRole } from '../../core/models/user.model';
import { hasAnyRole } from '../../core/store/auth.store';

/**
 * Signal vrai si l'utilisateur a un rôle d'écriture du module éthique
 * (secrétariat, coordination, admin tenant, super admin). Le serveur reste juge.
 * À appeler dans un contexte d'injection (initialiseur de champ).
 */
export const canWriteEthics = () =>
  hasAnyRole(SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN);

/**
 * Signal vrai si l'utilisateur peut gérer le comité (membres et leurs champs personnalisés) : coordination, admin tenant
 * ou super admin. Le secrétariat peut seulement lister. Le serveur reste juge.
 * À appeler dans un contexte d'injection (initialiseur de champ).
 */
export const canManageCommittee = () =>
  hasAnyRole(SystemRole.CE_COORDINATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN);
