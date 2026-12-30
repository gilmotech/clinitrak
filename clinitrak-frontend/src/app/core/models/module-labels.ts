import { ModuleCode } from './user.model';

/** Libellés français des modules vendables, pour les messages d'accès refusé. */
export const MODULE_LABEL: Record<string, string> = {
  [ModuleCode.CTC]: 'Clinical Trial Center',
  [ModuleCode.CTC_PATIENTS]: 'CTC — patients',
  [ModuleCode.CTC_MONITORING]: 'CTC — monitoring',
  [ModuleCode.CTC_QUALITY]: 'CTC — qualité',
  [ModuleCode.CTC_FINANCE]: 'CTC — finance',
  [ModuleCode.CTC_STATISTICS]: 'CTC — statistiques',
  [ModuleCode.CTC_TRIALDESK]: 'CTC — guichet',
  [ModuleCode.ETHICS]: 'Comité d\'éthique',
  [ModuleCode.PHARMACY]: 'Pharmacie',
  [ModuleCode.EXCHANGE]: 'Échanges externes',
  [ModuleCode.DOCUMENT]: 'Documents',
  [ModuleCode.BILLING]: 'Facturation',
  [ModuleCode.CUSTOM_FIELDS]: 'Champs configurables',
};
