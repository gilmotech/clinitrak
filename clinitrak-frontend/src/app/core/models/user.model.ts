/**
 * Modèles de données du domaine utilisateur (frontend).
 */

/** Représentation de l'utilisateur authentifié dans le store Angular. */
export interface CurrentUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  tenantId: string;
  roles: string[];
  /** Nom d'affichage complet. */
  readonly displayName: string;
}

/** Réponse du backend lors d'un login réussi. */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: CurrentUser;
}

/** Requête de login. */
export interface LoginCredentials {
  email: string;
  password: string;
}

/** Rôles système disponibles dans CliniTrak. */
export enum SystemRole {
  SUPER_ADMIN    = 'ROLE_SUPER_ADMIN',
  ADMIN_TENANT   = 'ROLE_ADMIN_TENANT',
  CE_SECRETARY   = 'ROLE_CE_SECRETARY',
  CE_COORDINATOR = 'ROLE_CE_COORDINATOR',
  CTC_DESK       = 'ROLE_CTC_DESK',
  CTC_CRA        = 'ROLE_CTC_CRA',
  CTC_PM         = 'ROLE_CTC_PM',
  CTC_COFI       = 'ROLE_CTC_COFI',
  CTC_MANAGER    = 'ROLE_CTC_MANAGER',
  /** Coordinateur d'études (terrain). */
  CTC_COORDINATOR = 'ROLE_CTC_COORDINATOR',
  CE_MEMBER      = 'ROLE_CE_MEMBER',
  PHARMACIST     = 'ROLE_PHARMACIST',
  INVESTIGATOR   = 'ROLE_INVESTIGATOR',
  EXTERNAL       = 'ROLE_EXTERNAL',
}

/**
 * Codes des modules vendables (catalogue d'auth-service, claim JWT `modules`).
 * Un sous-module n'est effectif que si son parent l'est (déjà calculé côté serveur).
 */
export enum ModuleCode {
  CTC      = 'CTC',
  CTC_PATIENTS   = 'CTC_PATIENTS',
  CTC_MONITORING = 'CTC_MONITORING',
  CTC_QUALITY    = 'CTC_QUALITY',
  CTC_FINANCE    = 'CTC_FINANCE',
  CTC_STATISTICS = 'CTC_STATISTICS',
  CTC_TRIALDESK  = 'CTC_TRIALDESK',
  ETHICS   = 'ETHICS',
  PHARMACY = 'PHARMACY',
  EXCHANGE = 'EXCHANGE',
  DOCUMENT = 'DOCUMENT',
  BILLING  = 'BILLING',
  /** Option payante : création et modification des champs configurables. */
  CUSTOM_FIELDS = 'CUSTOM_FIELDS',
}

/** Libellés français des rôles système. */
export const SYSTEM_ROLE_LABEL: Record<SystemRole, string> = {
  [SystemRole.SUPER_ADMIN]:     'Super administrateur',
  [SystemRole.ADMIN_TENANT]:    'Administrateur de l\'établissement',
  [SystemRole.CE_SECRETARY]:    'Secrétaire du comité d\'éthique',
  [SystemRole.CE_COORDINATOR]:  'Coordinateur du comité d\'éthique',
  [SystemRole.CTC_DESK]:        'Guichet CTC',
  [SystemRole.CTC_CRA]:         'Attaché de recherche clinique (CTC)',
  [SystemRole.CTC_PM]:          'Chef de projet CTC',
  [SystemRole.CTC_COFI]:        'Comptabilité CTC',
  [SystemRole.CTC_MANAGER]:     'Responsable CTC',
  [SystemRole.CTC_COORDINATOR]: 'Coordinateur d\'études (terrain)',
  [SystemRole.CE_MEMBER]:       'Membre du comité d\'éthique',
  [SystemRole.PHARMACIST]:      'Pharmacien',
  [SystemRole.INVESTIGATOR]:    'Investigateur',
  [SystemRole.EXTERNAL]:        'Utilisateur externe',
};

/** État d'authentification géré par le store de signals. */
export interface AuthState {
  user: CurrentUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}
