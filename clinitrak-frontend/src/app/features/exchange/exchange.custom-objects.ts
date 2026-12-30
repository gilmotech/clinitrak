import { CustomObjectType } from '../../core/custom-fields/custom-object-types';
import { ModuleCode } from '../../core/models/user.model';

/** Rôles externes du portail auxquels un champ peut être ouvert explicitement (liste vide = aucun externe). */
export const EXCHANGE_EXTERNAL_ROLES = ['ROLE_EXTERNAL_COMPANY', 'ROLE_EXTERNAL_INVESTIGATOR', 'ROLE_EXTERNAL_CE_REQUESTOR'];

/** Objets personnalisables du module (champs configurables) : une ligne par type d'objet. */
export const EXCHANGE_CUSTOM_OBJECTS: CustomObjectType[] = [
  {
    objectType: 'EXCHANGE_REQUEST',
    title: 'Demandes d’échange',
    module: ModuleCode.EXCHANGE,
    definitionsPath: '/v1/exchange/field-definitions',
    valuesPath: '/v1/exchange/custom-values',
    externalRoles: EXCHANGE_EXTERNAL_ROLES,
  },
];
