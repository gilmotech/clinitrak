import { inject } from '@angular/core';
import { LabelDictionary, LabelService } from './labels.service';

/** Libellés par défaut du module Éthique (en-têtes de tableaux et champs de formulaires). Clés stables {@code ethics.*}. */
export const ETHICS_LABELS: LabelDictionary = {
  'ethics.annualReport.receivedDate': 'Date réception',
  'ethics.annualReport.reminders': 'Rappels',
  'ethics.annualReport.status': 'Statut',
  'ethics.committeeMember.active': 'Actif',
  'ethics.committeeMember.email': 'E-mail',
  'ethics.committeeMember.fullName': 'Nom complet',
  'ethics.committeeMember.role': 'Rôle',
  'ethics.committeeMember.specialty': 'Spécialité',
  'ethics.committeeMember.title': 'Membres du comité',
  'ethics.correspondence.date': 'Date',
  'ethics.correspondence.recipient': 'Destinataire',
  'ethics.correspondence.reviewIdOptional': 'ID Avis CE (optionnel)',
  'ethics.correspondence.sent': 'Envoyé',
  'ethics.correspondence.subject': 'Sujet',
  'ethics.meeting.comments': 'Commentaires',
  'ethics.meeting.decision': 'Décision',
  'ethics.meeting.duration': 'Durée (min)',
  'ethics.meeting.notes': 'Notes',
  'ethics.meeting.study': 'Étude',
  'ethics.meeting.studyIdOptional': 'ID Étude (optionnel)',
  'ethics.meeting.time': 'Heure (ex: 14:00)',
  'ethics.meeting.type': 'Type',
  'ethics.review.ceNumber': 'N° CE',
  'ethics.review.comments': 'Commentaires',
  'ethics.review.commentsConditions': 'Commentaires / conditions',
  'ethics.review.committeeReviewDate': 'Date de revue du comité',
  'ethics.review.decision': 'Décision',
  'ethics.review.nextReview': 'Prochaine revue',
  'ethics.review.nextReviewRequired': 'Prochaine revue requise',
  'ethics.review.rapporteur': 'Rapporteur',
  'ethics.review.reviewDate': 'Date de revue',
  'ethics.review.study': 'Étude',
  'ethics.review.studyId': 'ID Étude',
  'ethics.review.submission': 'Soumission',
  'ethics.review.submissionDate': 'Date soumission',
  'ethics.review.type': 'Type',
};

/**
 * Enregistre (idempotent) les libellés par défaut du comité d'éthique ; à appeler dans l'initialiseur d'un champ de composant.
 *
 * @returns le service de libellés
 */
export function registerEthicsLabels(): LabelService {
  const labels = inject(LabelService);
  labels.register(ETHICS_LABELS);
  return labels;
}
