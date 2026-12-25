import { CustomObjectType } from '../../core/custom-fields/custom-object-types';
import { ModuleCode } from '../../core/models/user.model';

/** Objets personnalisables du module (champs configurables) : une ligne par type d'objet. */
export const CTC_CUSTOM_OBJECTS: CustomObjectType[] = [
  { objectType: 'CTC_STUDY', title: 'Dossiers CTC (promoteur)', module: ModuleCode.CTC, definitionsPath: '/v1/ctc/field-definitions' },
];
