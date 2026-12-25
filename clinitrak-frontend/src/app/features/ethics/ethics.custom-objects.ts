import { CustomObjectType } from '../../core/custom-fields/custom-object-types';
import { ModuleCode } from '../../core/models/user.model';

/** Objets personnalisables du module (champs configurables) : une ligne par type d'objet. */
export const ETHICS_CUSTOM_OBJECTS: CustomObjectType[] = [
  { objectType: 'ETHICS_REVIEW', title: 'Avis du comité d’éthique', module: ModuleCode.ETHICS, definitionsPath: '/v1/ethics/field-definitions' },
];
