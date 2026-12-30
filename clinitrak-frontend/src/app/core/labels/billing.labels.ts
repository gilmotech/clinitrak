/**
 * Libellés par défaut du module Facturation (clés stables {@code billing.*}). La personnalisation des libellés par
 * établissement n'est pas encore reportée sur cette interface : les textes sont ceux par défaut.
 */
export const BILLING_LABELS: Record<string, string> = {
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
 * @param key clé stable du libellé (ex. {@code billing.invoice.number})
 * @returns le texte par défaut, ou la clé si elle est inconnue
 */
export function billingLabel(key: string): string {
  return BILLING_LABELS[key] ?? key;
}
