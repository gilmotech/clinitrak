import { CustomObjectType } from '../../core/custom-fields/custom-object-types';
import { ModuleCode } from '../../core/models/user.model';

/** Objets personnalisables du module (champs configurables) : une ligne par type d'objet. */
export const ETHICS_CUSTOM_OBJECTS: CustomObjectType[] = [
  { objectType: 'ETHICS_REVIEW', title: 'Avis du comité d’éthique', module: ModuleCode.ETHICS, definitionsPath: '/v1/ethics/field-definitions', valuesPath: '/v1/ethics/custom-values' },
  { objectType: 'ETHICS_MEETING', title: 'Réunions du comité', module: ModuleCode.ETHICS, definitionsPath: '/v1/ethics/field-definitions', valuesPath: '/v1/ethics/custom-values' },
  { objectType: 'ETHICS_ANNUAL_REPORT', title: 'Rapports annuels', module: ModuleCode.ETHICS, definitionsPath: '/v1/ethics/field-definitions', valuesPath: '/v1/ethics/custom-values' },
  { objectType: 'ETHICS_CORRESPONDENCE', title: 'Courriers', module: ModuleCode.ETHICS, definitionsPath: '/v1/ethics/field-definitions', valuesPath: '/v1/ethics/custom-values' },
  { objectType: 'ETHICS_COMMITTEE_MEMBER', title: 'Membres du comité', module: ModuleCode.ETHICS, definitionsPath: '/v1/ethics/field-definitions', valuesPath: '/v1/ethics/custom-values' },
];
