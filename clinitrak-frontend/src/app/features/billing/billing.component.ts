import { Component, ChangeDetectionStrategy } from '@angular/core';
import { CardModule } from 'primeng/card';

/**
 * Composant placeholder du module Facturation.
 *
 * <p>Ce module sera implemente dans une session ulterieure.
 * Il gerera la facturation des etudes cliniques (CTC/COFI).
 */
@Component({
  selector: 'app-billing',
  standalone: true,
  imports: [CardModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col items-center justify-center min-h-64 text-center">
      <i class="pi pi-euro text-5xl text-gray-300 mb-4"></i>
      <h2 class="text-xl font-semibold text-gray-600">Module Facturation</h2>
      <p class="text-sm text-gray-400 mt-2 max-w-md">
        Ce module est en cours de developpement.
        Il permettra la gestion de la facturation des etudes cliniques.
      </p>
    </div>
  `,
})
export class BillingComponent {}
