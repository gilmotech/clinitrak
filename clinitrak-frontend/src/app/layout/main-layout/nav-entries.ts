import { GdsIconName } from '@gilmotech/design-system';
import { GtNavItem } from '@gilmotech/design-system/app';
import { ModuleCode, SystemRole } from '../../core/models/user.model';
import { EXCHANGE_STAFF_ROLES } from '../../features/exchange-requests/exchange-requests.permissions';

/** Entrée de navigation de la sidebar. */
export interface NavEntry {
  label: string;
  icon: GdsIconName;
  route: string;
  /** Rôles autorisés : absent ou vide = tous les utilisateurs connectés. */
  roles?: SystemRole[];
  /** Module vendable requis (claim JWT {@code modules}) : absent = socle, toujours proposé. */
  module?: ModuleCode;
  /** L'entrée ne s'allume que sur sa propre adresse (parent d'autres entrées). */
  exact?: boolean;
}

/** Toutes les entrées du menu principal, dans l'ordre d'affichage. */
export const NAV_ENTRIES: NavEntry[] = [
  { label: 'Tableau de bord', icon: 'home', route: '/dashboard' },
  { label: 'Études', icon: 'clipboard-list', route: '/studies', module: ModuleCode.CTC },
  { label: 'Éthique (CE)', icon: 'file-check', route: '/ethics', module: ModuleCode.ETHICS,
    roles: [SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
  { label: 'CTC', icon: 'activity', route: '/ctc', module: ModuleCode.CTC,
    roles: [SystemRole.CTC_DESK, SystemRole.CTC_CRA, SystemRole.CTC_PM, SystemRole.CTC_COFI, SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
  { label: 'Pharmacie', icon: 'package', route: '/pharmacy', module: ModuleCode.PHARMACY,
    roles: [SystemRole.PHARMACIST, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
  { label: 'Facturation', icon: 'credit-card', route: '/billing', module: ModuleCode.BILLING,
    roles: [SystemRole.CTC_COFI, SystemRole.CTC_PM, SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN, SystemRole.PHARMACIST, SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR] },
  { label: 'Demandes d\'échange', icon: 'inbox', route: '/exchange-requests',
    roles: EXCHANGE_STAFF_ROLES, module: ModuleCode.EXCHANGE },
  { label: 'Échanges externes', icon: 'external-link', route: '/exchange',
    roles: [SystemRole.EXTERNAL, SystemRole.INVESTIGATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN], module: ModuleCode.EXCHANGE },
  { label: 'Documents', icon: 'file-text', route: '/documents', module: ModuleCode.DOCUMENT },
  { label: 'Administration', icon: 'settings', route: '/admin', exact: true,
    roles: [SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
  { label: 'Entités d\'échange', icon: 'building', route: '/admin/exchange-destinations',
    roles: [SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN], module: ModuleCode.EXCHANGE },
  { label: 'Champs configurables', icon: 'tag', route: '/admin/personalization/fields',
    roles: [SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN], module: ModuleCode.CUSTOM_FIELDS },
  { label: 'Liens externes', icon: 'link', route: '/admin/links',
    roles: [SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
];

/**
 * Entrées visibles : le rôle ET le module souscrit doivent convenir.
 *
 * @param hasRole vrai si l'utilisateur a l'un des rôles
 * @param hasModule vrai si le module est souscrit par l'établissement
 */
export function visibleNavEntries(
  hasRole: (roles: SystemRole[]) => boolean,
  hasModule: (module: ModuleCode) => boolean,
): NavEntry[] {
  return NAV_ENTRIES.filter(e => (!e.roles?.length || hasRole(e.roles)) && (!e.module || hasModule(e.module)));
}

/** @param e entrée @returns l'entrée au format du shell */
export function toShellItem(e: NavEntry): GtNavItem {
  return { label: e.label, icon: e.icon, link: e.route, exact: e.exact ?? e.route === '/dashboard' };
}
