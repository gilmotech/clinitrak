import { Component, computed, input } from '@angular/core';
import { EXCHANGE_STATUS_LABELS, ExchangeStatus } from '../../core/models/exchange.model';

/** Classes Tailwind (clair et sombre) par statut. */
const STATUS_CLASSES: Record<ExchangeStatus, string> = {
  [ExchangeStatus.DRAFT]:        'tw-bg-gray-100 tw-text-gray-700 dark:tw-bg-gray-700 dark:tw-text-gray-100',
  [ExchangeStatus.SUBMITTED]:    'tw-bg-blue-100 tw-text-blue-800 dark:tw-bg-blue-900 dark:tw-text-blue-100',
  [ExchangeStatus.UNDER_REVIEW]: 'tw-bg-amber-100 tw-text-amber-800 dark:tw-bg-amber-900 dark:tw-text-amber-100',
  [ExchangeStatus.ACCEPTED]:     'tw-bg-green-100 tw-text-green-800 dark:tw-bg-green-900 dark:tw-text-green-100',
  [ExchangeStatus.REJECTED]:     'tw-bg-red-100 tw-text-red-800 dark:tw-bg-red-900 dark:tw-text-red-100',
  [ExchangeStatus.MORE_INFO]:    'tw-bg-orange-100 tw-text-orange-800 dark:tw-bg-orange-900 dark:tw-text-orange-100',
};

/** Pastille colorée du statut d'une demande d'échange (texte toujours présent : la couleur n'est pas seule porteuse du sens). */
@Component({
  selector: 'app-exchange-status-tag',
  standalone: true,
  template: `<span class="tw-inline-block tw-px-2 tw-py-0.5 tw-rounded-full tw-text-xs tw-font-semibold" [class]="classes()">{{ label() }}</span>`,
})
export class ExchangeStatusTagComponent {
  /** Statut à afficher. */
  readonly status = input.required<ExchangeStatus>();
  protected readonly label = computed(() => EXCHANGE_STATUS_LABELS[this.status()] ?? this.status());
  protected readonly classes = computed(() => STATUS_CLASSES[this.status()] ?? STATUS_CLASSES[ExchangeStatus.DRAFT]);
}
