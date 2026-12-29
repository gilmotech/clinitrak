import { CustomObjectType } from '../../core/custom-fields/custom-object-types';
import { ModuleCode } from '../../core/models/user.model';

/** Objets personnalisables du module (champs configurables) : une ligne par type d'objet. */
export const CTC_CUSTOM_OBJECTS: CustomObjectType[] = [
  { objectType: 'CTC_STUDY', title: 'Dossiers CTC (promoteur)', module: ModuleCode.CTC, definitionsPath: '/v1/ctc/field-definitions', valuesPath: '/v1/ctc/custom-values' },
  { objectType: 'CTC_CONTRACT', title: 'Contrats financiers', module: ModuleCode.CTC, definitionsPath: '/v1/ctc/field-definitions', valuesPath: '/v1/ctc/custom-values' },
  { objectType: 'CTC_DESK_REQUEST', title: 'Demandes au Trial Desk', module: ModuleCode.CTC, definitionsPath: '/v1/ctc/field-definitions', valuesPath: '/v1/ctc/custom-values' },
  { objectType: 'CTC_MONITORING_VISIT', title: 'Visites de monitoring', module: ModuleCode.CTC, definitionsPath: '/v1/ctc/field-definitions', valuesPath: '/v1/ctc/custom-values' },
  { objectType: 'CTC_QUALITY_EVENT', title: 'Événements qualité', module: ModuleCode.CTC, definitionsPath: '/v1/ctc/field-definitions', valuesPath: '/v1/ctc/custom-values' },
  { objectType: 'CTC_STATISTICS_REQUEST', title: 'Demandes de statistiques', module: ModuleCode.CTC, definitionsPath: '/v1/ctc/field-definitions', valuesPath: '/v1/ctc/custom-values' },
];
