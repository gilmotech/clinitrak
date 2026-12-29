import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { GdsBadge } from '@gilmotech/design-system';
import { EXCHANGE_STATUS_LABELS, EXCHANGE_STATUS_SEVERITY, ExchangeStatus } from '../../core/models/exchange.model';

/**
 * Pastille de statut d'une demande d'échange ({@code gds-badge}) : libellé français et nuance selon le statut.
 */
@Component({
  selector: 'app-exchange-status-tag',
  standalone: true,
  imports: [GdsBadge],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<gds-badge [variant]="variant()" dot>{{ label() }}</gds-badge>`,
})
export class ExchangeStatusTagComponent {
  /** Statut à afficher. */
  readonly status = input.required<ExchangeStatus>();

  protected readonly label = computed(() => EXCHANGE_STATUS_LABELS[this.status()] ?? this.status());
  protected readonly variant = computed(() => EXCHANGE_STATUS_SEVERITY[this.status()] ?? 'neutral');
}
