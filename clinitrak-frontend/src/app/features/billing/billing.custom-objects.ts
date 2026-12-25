import { CustomObjectType } from '../../core/custom-fields/custom-object-types';
import { ModuleCode } from '../../core/models/user.model';

/** Objets personnalisables du module (champs configurables) : une ligne par type d'objet. */
export const BILLING_CUSTOM_OBJECTS: CustomObjectType[] = [
  { objectType: 'INVOICE', title: 'Factures', module: ModuleCode.BILLING, definitionsPath: '/v1/billing/field-definitions', valuesPath: '/v1/billing/custom-values', printable: true },
];
