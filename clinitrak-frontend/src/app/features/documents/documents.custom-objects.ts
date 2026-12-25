import { CustomObjectType } from '../../core/custom-fields/custom-object-types';
import { ModuleCode } from '../../core/models/user.model';

/** Objets personnalisables du module (champs configurables) : une ligne par type d'objet. */
export const DOCUMENTS_CUSTOM_OBJECTS: CustomObjectType[] = [
  { objectType: 'DOCUMENT', title: 'Documents', module: ModuleCode.DOCUMENT, definitionsPath: '/v1/documents/field-definitions', valuesPath: '/v1/documents/custom-values' },
];
