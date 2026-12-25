import { inject } from '@angular/core';
import { LabelDictionary, LabelService } from './labels.service';

/** Libellés par défaut du module Pharmacie (en-têtes de tableaux et champs de formulaires). Clés stables {@code pharmacy.*}. */
export const PHARMACY_LABELS: LabelDictionary = {
  'pharmacy.dispensation.date': 'Date',
  'pharmacy.dispensation.drug': 'Médicament',
  'pharmacy.dispensation.notes': 'Notes',
  'pharmacy.dispensation.prescriptionRef': 'Référence ordonnance',
  'pharmacy.dispensation.quantityShort': 'Qté',
  'pharmacy.dispensation.visit': 'Visite',
  'pharmacy.dispensation.visitNumber': 'Numéro de visite',
  'pharmacy.stock.batch': 'Lot',
  'pharmacy.stock.drug': 'Médicament',
  'pharmacy.stock.expiry': 'Péremption',
  'pharmacy.stock.location': 'Emplacement',
  'pharmacy.stock.newStatus': 'Nouveau statut',
  'pharmacy.stock.quantity': 'Quantité',
  'pharmacy.stock.status': 'Statut',
  'pharmacy.stock.study': 'Étude',
  'pharmacy.stock.unit': 'Unité',
  'pharmacy.unblinding.date': 'Date',
  'pharmacy.unblinding.patient': 'Patient',
  'pharmacy.unblinding.reason': 'Raison',
  'pharmacy.unblinding.requester': 'Demandeur',
  'pharmacy.unblinding.study': 'Étude',
  'pharmacy.unblinding.treatment': 'Traitement',
};

/**
 * Enregistre (idempotent) les libellés par défaut de la pharmacie ; à appeler dans l'initialiseur d'un champ de composant.
 *
 * @returns le service de libellés
 */
export function registerPharmacyLabels(): LabelService {
  const labels = inject(LabelService);
  labels.register(PHARMACY_LABELS);
  return labels;
}
