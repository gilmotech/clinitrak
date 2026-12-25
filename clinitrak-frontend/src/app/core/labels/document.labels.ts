import { inject } from '@angular/core';
import { LabelDictionary, LabelService } from './labels.service';

/** Libellés par défaut de la gestion documentaire (en-têtes de tableaux et champs de formulaires). Clés stables {@code document.*}. */
export const DOCUMENT_LABELS: LabelDictionary = {
  'document.file.description': 'Description (optionnel)',
  'document.file.module': 'Module',
  'document.file.size': 'Taille',
  'document.file.type': 'Type de document',
  'document.file.typeShort': 'Type',
  'document.file.uploadedBy': 'Depose par',
  'document.file.version': 'Version',
};

/**
 * Enregistre (idempotent) les libellés par défaut de la gestion documentaire ; à appeler dans l'initialiseur d'un champ de composant.
 *
 * @returns le service de libellés
 */
export function registerDocumentLabels(): LabelService {
  const labels = inject(LabelService);
  labels.register(DOCUMENT_LABELS);
  return labels;
}
