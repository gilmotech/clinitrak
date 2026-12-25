import { CustomObjectType } from '../../core/custom-fields/custom-object-types';
import { ModuleCode } from '../../core/models/user.model';

/** Objets personnalisables du module (champs configurables) : une ligne par type d'objet. */
export const PHARMACY_CUSTOM_OBJECTS: CustomObjectType[] = [
  { objectType: 'DRUG', title: 'Médicaments', module: ModuleCode.PHARMACY, definitionsPath: '/v1/pharmacy/field-definitions', valuesPath: '/v1/pharmacy/custom-values' },
  { objectType: 'DISPENSATION', title: 'Dispensations', module: ModuleCode.PHARMACY, definitionsPath: '/v1/pharmacy/field-definitions', valuesPath: '/v1/pharmacy/custom-values' },
  { objectType: 'DRUG_STOCK', title: 'Stocks de médicaments', module: ModuleCode.PHARMACY, definitionsPath: '/v1/pharmacy/field-definitions', valuesPath: '/v1/pharmacy/custom-values' },
];
