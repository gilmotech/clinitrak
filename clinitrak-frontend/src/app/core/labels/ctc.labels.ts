import { inject } from '@angular/core';
import { LabelDictionary, LabelService } from './labels.service';

/** Libellés par défaut du module CTC (tableau des contrats financiers). Clés stables {@code ctc.*}. */
export const CTC_LABELS: LabelDictionary = {
  'ctc.contract.study': 'Étude',
  'ctc.contract.type': 'Type',
  'ctc.contract.date': 'Date',
  'ctc.contract.amount': 'Montant',
  'ctc.contract.currency': 'Devise',
  'ctc.contract.status': 'Statut',
  'ctc.contract.billing': 'Facturation',
  'ctc.sponsorStudy.budgetTotal': 'Budget total (EUR)',
  'ctc.sponsorStudy.projectManager': 'Chef de projet (identifiant)',
  'ctc.sponsorStudy.study': 'Étude (identifiant)',
  'ctc.billingPlan.customer': 'Client à facturer',
  'ctc.billingPlan.vatRate': 'TVA (%)',
  'ctc.billingPlan.vatNumber': 'N° de TVA',
  'ctc.billingPlan.address': 'Adresse',
  'ctc.billingPlan.paymentTerms': 'Conditions de paiement',
};

/**
 * Enregistre (idempotent) les libellés par défaut du CTC ; à appeler dans l'initialiseur d'un champ de composant.
 *
 * @returns le service de libellés
 */
export function registerCtcLabels(): LabelService {
  const labels = inject(LabelService);
  labels.register(CTC_LABELS);
  return labels;
}
