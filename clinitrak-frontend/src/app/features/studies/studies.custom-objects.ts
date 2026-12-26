import { CustomObjectType } from '../../core/custom-fields/custom-object-types';
import { ModuleCode } from '../../core/models/user.model';

/** Objets personnalisables du module (champs configurables) : une ligne par type d'objet. */
export const STUDY_CUSTOM_OBJECTS: CustomObjectType[] = [
  { objectType: 'STUDY', title: 'Études cliniques', module: ModuleCode.CTC, definitionsPath: '/v1/studies/field-definitions', valuesPath: '/v1/studies/custom-values' },
  { objectType: 'STUDY_CONTACT', title: 'Contacts d’étude', module: ModuleCode.CTC, definitionsPath: '/v1/studies/field-definitions', valuesPath: '/v1/studies/custom-values' },
  { objectType: 'STUDY_SUBMISSION', title: 'Soumissions', module: ModuleCode.CTC, definitionsPath: '/v1/studies/field-definitions', valuesPath: '/v1/studies/custom-values' },
];
