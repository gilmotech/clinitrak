import { Component, ChangeDetectionStrategy } from '@angular/core';
import { GdsIcon } from '@gilmotech/design-system';
import { GtPageHeader } from '@gilmotech/design-system/app';

/**
 * Composant placeholder du module Facturation.
 *
 * <p>Ce module sera implémenté dans une session ultérieure.
 * Il gérera la facturation des études cliniques (CTC/COFI).
 */
@Component({
  selector: 'app-billing',
  standalone: true,
  imports: [GdsIcon, GtPageHeader],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">
      <gt-page-header heading="Facturation" subtitle="Facturation des études cliniques" />
      <div class="flex min-h-64 flex-col items-center justify-center text-center">
        <gds-icon name="credit-card" [size]="48" class="mb-4 text-ink-faint" />
        <h2 class="text-xl font-semibold text-ink">Module Facturation</h2>
        <p class="mt-2 max-w-md text-sm text-ink-soft">
          Ce module est en cours de développement.
          Il permettra la gestion de la facturation des études cliniques.
        </p>
      </div>
    </div>
  `,
})
export class BillingComponent {}
