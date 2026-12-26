import { SystemRole } from '../../core/models/user.model';

/**
 * Rôles autorisés par le serveur sur {@code /api/v1/exchange/internal/**} (CTC_MANAGER, CTC_COORDINATOR, CE_MEMBER, SUPER_ADMIN).
 * Ne pas élargir côté écran : l'ADMIN_TENANT n'a accès qu'aux champs configurables, pas au traitement.
 */
export const EXCHANGE_STAFF_ROLES: SystemRole[] = [SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.CE_MEMBER, SystemRole.SUPER_ADMIN];
