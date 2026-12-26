import { inject } from '@angular/core';
import { LabelDictionary, LabelService } from './labels.service';

/** Libellés par défaut des études cliniques (en-têtes de tableaux et champs de formulaires). Clés stables {@code study.*}. */
export const STUDY_LABELS: LabelDictionary = {
  'study.contact.email': 'Email',
  'study.contact.firstName': 'Prénom',
  'study.contact.lastName': 'Nom',
  'study.contact.organization': 'Organisation',
  'study.contact.phone': 'Téléphone',
  'study.contact.primary': 'Principal',
  'study.core.acronym': 'Acronyme',
  'study.core.ctisNumber': 'N° CTIS',
  'study.core.cusl': 'CUSL',
  'study.core.enrollment': 'Inclusion',
  'study.core.enrollmentTarget': 'Objectif d\u2019inclusion',
  'study.core.ethicsNumber': 'N° Éthique',
  'study.core.eudractNumber': 'N° EudraCT',
  'study.core.phase': 'Phase',
  'study.core.plannedEndDate': 'Date de fin prévue',
  'study.core.principalInvestigator': 'Investigateur principal',
  'study.core.sponsor': 'Sponsor',
  'study.core.sponsorType': 'Type sponsor',
  'study.core.startDate': 'Date de début',
  'study.core.status': 'Statut',
  'study.core.studyType': 'Type d\u2019étude',
  'study.core.therapeuticArea': 'Aire thérapeutique',
  'study.core.titleKeyword': 'Titre / Mot-clé',
  'study.core.type': 'Type',
  'study.patient.code': 'Code patient',
  'study.patient.inclusionDate': 'Date inclusion',
  'study.patient.siteCode': 'Site',
  'study.status.changeDate': 'Date de changement',
  'study.status.comment': 'Commentaire',
  'study.status.newStatus': 'Nouveau statut',
  'study.submission.date': 'Date soumission',
  'study.submission.deadline': 'Date limite',
  'study.submission.notes': 'Notes',
  'study.submission.reference': 'Référence',
  'study.submission.submittedBy': 'Soumis par',
  'study.submission.type': 'Type de soumission',
  'study.submission.typeShort': 'Type',
};

/**
 * Enregistre (idempotent) les libellés par défaut des études cliniques ; à appeler dans l'initialiseur d'un champ de composant.
 *
 * @returns le service de libellés
 */
export function registerStudyLabels(): LabelService {
  const labels = inject(LabelService);
  labels.register(STUDY_LABELS);
  return labels;
}
