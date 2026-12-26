/** Rôles internes utilisés par les scénarios (un compte de développement par rôle). */
export type Role =
  | 'CTC_PM'
  | 'CTC_MANAGER'
  | 'CTC_COORDINATOR'
  | 'CTC_COFI'
  | 'CE_SECRETARY'
  | 'CE_COORDINATOR'
  | 'CE_MEMBER'
  | 'PHARMACIST'
  | 'ADMIN_TENANT';

export const ALL_ROLES: Role[] = [
  'CTC_PM', 'CTC_MANAGER', 'CTC_COORDINATOR', 'CTC_COFI', 'CE_SECRETARY', 'CE_COORDINATOR', 'CE_MEMBER', 'PHARMACIST', 'ADMIN_TENANT',
];

/** Rôle tel que le renvoie l'API (préfixe Spring Security). */
export const authority = (role: Role): string => `ROLE_${role}`;
