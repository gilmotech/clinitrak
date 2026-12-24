import { Component, computed, input, ChangeDetectionStrategy } from '@angular/core';
import { GdsBadge, GdsBadgeVariant } from '@gilmotech/design-system';
import { StudyStatus } from '../../../core/models/study.model';

/**
 * Mapping des statuts d'étude vers leurs libellés français.
 *
 * @internal
 */
const STATUS_LABELS: Record<StudyStatus, string> = {
  [StudyStatus.DRAFT]:     'Brouillon',
  [StudyStatus.SUBMITTED]: 'Soumis',
  [StudyStatus.APPROVED]:  'Approuvé',
  [StudyStatus.ONGOING]:   'En cours',
  [StudyStatus.SUSPENDED]: 'Suspendu',
  [StudyStatus.CLOSED]:    'Clôturé',
  [StudyStatus.WITHDRAWN]: 'Retiré',
};

/**
 * Mapping des statuts d'étude vers les variantes de badge.
 *
 * @internal
 */
const STATUS_SEVERITY: Record<StudyStatus, GdsBadgeVariant> = {
  [StudyStatus.DRAFT]:     'neutral',
  [StudyStatus.SUBMITTED]: 'info',
  [StudyStatus.APPROVED]:  'success',
  [StudyStatus.ONGOING]:   'success',
  [StudyStatus.SUSPENDED]: 'warning',
  [StudyStatus.CLOSED]:    'neutral',
  [StudyStatus.WITHDRAWN]: 'danger',
};

/**
 * Composant badge d'affichage du statut d'une étude clinique.
 *
 * <p>Utilise le composant {@code gds-badge} avec la couleur sémantique
 * correspondant au statut. Basé sur les signals Angular pour la réactivité.
 *
 * @example
 * ```html
 * <ct-study-status-badge [status]="study.currentStatus" />
 * ```
 */
@Component({
  selector: 'ct-study-status-badge',
  standalone: true,
  imports: [GdsBadge],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<gds-badge [variant]="severity()">{{ label() }}</gds-badge>`,
})
export class StudyStatusBadgeComponent {

  /** Statut de l'étude à afficher (obligatoire). */
  status = input.required<StudyStatus>();

  /** Libellé français calculé depuis le statut. */
  protected readonly label = computed(() => STATUS_LABELS[this.status()] ?? this.status());

  /** Variante du badge calculée depuis le statut. */
  protected readonly severity = computed<GdsBadgeVariant>(
    () => STATUS_SEVERITY[this.status()] ?? 'neutral'
  );
}
