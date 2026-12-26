import { inject } from '@angular/core';
import { LabelDictionary, LabelService } from './labels.service';

/**
 * Libellés par défaut du module Facturation (clés stables {@code billing.*}). Les clés ne changent jamais ; seuls les textes
 * peuvent être redéfinis par établissement (v2).
 */
export const BILLING_LABELS: LabelDictionary = {
  'billing.invoice.number': 'N°',
  'billing.invoice.customer': 'Client',
  'billing.invoice.study': 'Étude',
  'billing.invoice.issueDate': 'Émission',
  'billing.invoice.dueDate': 'Échéance',
  'billing.invoice.total': 'Total TTC',
  'billing.invoice.status': 'Statut',
  'billing.invoice.notes': 'Notes',
  'billing.invoice.lines': 'Lignes',
  'billing.customer.name': 'Nom',
  'billing.customer.vatNumber': 'N° de TVA',
  'billing.customer.address': 'Adresse',
  'billing.invoice.studyReference': 'Référence d’étude',
  'billing.invoice.paymentDue': 'Échéance de paiement',
  'billing.line.description': 'Description',
  'billing.line.quantity': 'Quantité',
  'billing.line.quantityShort': 'Qté',
  'billing.line.unitPrice': 'Prix unit. HT',
  'billing.line.unitPriceShort': 'Prix unit.',
  'billing.line.vatRatePercent': 'TVA %',
  'billing.line.vat': 'TVA',
  'billing.line.excl': 'HT',
  'billing.settings.legalName': 'Dénomination',
  'billing.settings.address': 'Adresse',
  'billing.settings.vatNumber': 'N° de TVA',
  'billing.settings.iban': 'IBAN',
  'billing.settings.bic': 'BIC',
  'billing.settings.paymentTerms': 'Conditions de paiement',
  'billing.settings.footer': 'Pied de page',
  'billing.status.DRAFT': 'Brouillon',
  'billing.status.ISSUED': 'Émise',
  'billing.status.PAID': 'Payée',
  'billing.status.CANCELLED': 'Annulée',
  'billing.status.all': 'Tous les statuts',
};

/**
 * Enregistre (une seule fois, idempotent) les libellés par défaut de la facturation ; à appeler dans l'initialiseur d'un champ
 * de composant ({@code labels = registerBillingLabels()}).
 *
 * @returns le service de libellés
 */
export function registerBillingLabels(): LabelService {
  const labels = inject(LabelService);
  labels.register(BILLING_LABELS);
  return labels;
}
