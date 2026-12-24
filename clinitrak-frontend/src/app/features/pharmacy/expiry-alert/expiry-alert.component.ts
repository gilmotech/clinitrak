import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { BadgeModule } from 'primeng/badge';
import { CardModule } from 'primeng/card';
import { TagModule } from 'primeng/tag';
import { PharmacyService } from '../../../core/services/pharmacy.service';
import {
  AlertType,
  PharmacyAlert,
  PharmacyAlertsResponse,
} from '../../../core/models/pharmacy.model';

/**
 * Composant affichage des alertes pharmacie actives.
 *
 * <p>Charge les alertes via {@link PharmacyService#getAlerts} au init et les
 * regroupe par type à l'aide d'un computed signal.
 *
 * <p>Les sections sont affichées par ordre de criticité :
 * <ol>
 *   <li>Péremptions dans 7 jours (danger)</li>
 *   <li>Péremptions dans 30 jours (avertissement)</li>
 *   <li>Stocks faibles (avertissement)</li>
 *   <li>Articles en quarantaine (info)</li>
 * </ol>
 */
@Component({
  selector: 'app-expiry-alert',
  standalone: true,
  imports: [CommonModule, DatePipe, RouterLink, BadgeModule, CardModule, TagModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="space-y-4">

      <!-- En-tête -->
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">Alertes pharmacie</h2>
          <p class="text-sm text-gray-500 mt-1">
            @if (alertsResponse()) {
              {{ alertsResponse()!.alerts.length }} alerte(s) active(s)
              @if (alertsResponse()!.criticalCount > 0) {
                — <span class="text-red-600 font-semibold">{{ alertsResponse()!.criticalCount }} critique(s)</span>
              }
            }
          </p>
        </div>
      </div>

      <!-- Chargement -->
      @if (isLoading()) {
        <div class="flex justify-center py-12">
          <i class="pi pi-spin pi-spinner text-4xl text-blue-500"></i>
        </div>
      }

      <!-- Aucune alerte -->
      @if (!isLoading() && !alertsResponse()?.alerts?.length) {
        <div class="p-12 text-center text-green-600">
          <i class="pi pi-check-circle text-5xl block mb-3"></i>
          <p class="text-lg font-medium">Aucune alerte active</p>
          <p class="text-sm text-gray-500 mt-1">Tous les stocks sont dans les limites normales.</p>
        </div>
      }

      <!-- Section péremptions J-7 (danger) -->
      @if (alertsByType()[AlertType.EXPIRY_7]?.length) {
        <p-card styleClass="border border-red-300 bg-red-50">
          <ng-template pTemplate="header">
            <div class="flex items-center gap-2 px-4 pt-4 pb-2">
              <i class="pi pi-exclamation-triangle text-red-500 text-lg"></i>
              <span class="font-bold text-red-700">Péremptions dans 7 jours</span>
              <p-badge
                [value]="alertsByType()[AlertType.EXPIRY_7].length.toString()"
                severity="danger"
              />
            </div>
          </ng-template>
          <div class="divide-y divide-red-100">
            @for (alert of alertsByType()[AlertType.EXPIRY_7]; track alert.drugName) {
              <div class="flex justify-between items-center py-2 px-1">
                <div>
                  <span class="text-sm font-medium text-gray-800">{{ alert.drugName }}</span>
                  <span class="text-xs text-gray-500 ml-2">— {{ alert.studyId | slice:0:8 }}…</span>
                </div>
                <span class="text-sm text-red-700 font-medium">{{ alert.detail }}</span>
              </div>
            }
          </div>
        </p-card>
      }

      <!-- Section péremptions J-30 (avertissement) -->
      @if (alertsByType()[AlertType.EXPIRY_30]?.length) {
        <p-card styleClass="border border-amber-300 bg-amber-50">
          <ng-template pTemplate="header">
            <div class="flex items-center gap-2 px-4 pt-4 pb-2">
              <i class="pi pi-clock text-amber-500 text-lg"></i>
              <span class="font-bold text-amber-700">Péremptions dans 30 jours</span>
              <p-badge
                [value]="alertsByType()[AlertType.EXPIRY_30].length.toString()"
                severity="warning"
              />
            </div>
          </ng-template>
          <div class="divide-y divide-amber-100">
            @for (alert of alertsByType()[AlertType.EXPIRY_30]; track alert.drugName) {
              <div class="flex justify-between items-center py-2 px-1">
                <div>
                  <span class="text-sm font-medium text-gray-800">{{ alert.drugName }}</span>
                  <span class="text-xs text-gray-500 ml-2">— {{ alert.studyId | slice:0:8 }}…</span>
                </div>
                <span class="text-sm text-amber-700 font-medium">{{ alert.detail }}</span>
              </div>
            }
          </div>
        </p-card>
      }

      <!-- Section stocks faibles (avertissement) -->
      @if (alertsByType()[AlertType.LOW_STOCK]?.length) {
        <p-card styleClass="border border-orange-300 bg-orange-50">
          <ng-template pTemplate="header">
            <div class="flex items-center gap-2 px-4 pt-4 pb-2">
              <i class="pi pi-chart-bar text-orange-500 text-lg"></i>
              <span class="font-bold text-orange-700">Stocks faibles</span>
              <p-badge
                [value]="alertsByType()[AlertType.LOW_STOCK].length.toString()"
                severity="warning"
              />
            </div>
          </ng-template>
          <div class="divide-y divide-orange-100">
            @for (alert of alertsByType()[AlertType.LOW_STOCK]; track alert.drugName) {
              <div class="flex justify-between items-center py-2 px-1">
                <div>
                  <span class="text-sm font-medium text-gray-800">{{ alert.drugName }}</span>
                  <span class="text-xs text-gray-500 ml-2">— {{ alert.studyId | slice:0:8 }}…</span>
                </div>
                <span class="text-sm text-orange-700 font-medium">{{ alert.detail }}</span>
              </div>
            }
          </div>
        </p-card>
      }

      <!-- Section quarantaine (info) -->
      @if (alertsByType()[AlertType.QUARANTINE]?.length) {
        <p-card styleClass="border border-blue-300 bg-blue-50">
          <ng-template pTemplate="header">
            <div class="flex items-center gap-2 px-4 pt-4 pb-2">
              <i class="pi pi-shield text-blue-500 text-lg"></i>
              <span class="font-bold text-blue-700">Articles en quarantaine</span>
              <p-badge
                [value]="alertsByType()[AlertType.QUARANTINE].length.toString()"
                severity="info"
              />
            </div>
          </ng-template>
          <div class="divide-y divide-blue-100">
            @for (alert of alertsByType()[AlertType.QUARANTINE]; track alert.drugName) {
              <div class="flex justify-between items-center py-2 px-1">
                <div>
                  <span class="text-sm font-medium text-gray-800">{{ alert.drugName }}</span>
                  <span class="text-xs text-gray-500 ml-2">— {{ alert.studyId | slice:0:8 }}…</span>
                </div>
                <span class="text-sm text-blue-700 font-medium">{{ alert.detail }}</span>
              </div>
            }
          </div>
        </p-card>
      }

    </div>
  `,
})
export class ExpiryAlertComponent implements OnInit {

  private readonly pharmacyService = inject(PharmacyService);

  /** Indicateur de chargement. */
  protected readonly isLoading = signal(false);

  /** Réponse brute de l'API alertes. */
  protected readonly alertsResponse = signal<PharmacyAlertsResponse | null>(null);

  /** Expose l'enum AlertType au template. */
  protected readonly AlertType = AlertType;

  /**
   * Alertes groupées par type (EXPIRY_7, EXPIRY_30, LOW_STOCK, QUARANTINE).
   */
  protected readonly alertsByType = computed<Record<AlertType, PharmacyAlert[]>>(() => {
    const a = this.alertsResponse();
    if (!a) {
      return {
        [AlertType.EXPIRY_7]:   [],
        [AlertType.EXPIRY_30]:  [],
        [AlertType.LOW_STOCK]:  [],
        [AlertType.QUARANTINE]: [],
      };
    }
    return {
      [AlertType.EXPIRY_7]:   a.alerts.filter(x => x.type === AlertType.EXPIRY_7),
      [AlertType.EXPIRY_30]:  a.alerts.filter(x => x.type === AlertType.EXPIRY_30),
      [AlertType.LOW_STOCK]:  a.alerts.filter(x => x.type === AlertType.LOW_STOCK),
      [AlertType.QUARANTINE]: a.alerts.filter(x => x.type === AlertType.QUARANTINE),
    };
  });

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadAlerts();
  }

  /**
   * Charge les alertes pharmacie actives depuis l'API.
   */
  private loadAlerts(): void {
    this.isLoading.set(true);
    this.pharmacyService.getAlerts().subscribe({
      next: response => {
        this.alertsResponse.set(response);
        this.isLoading.set(false);
      },
      error: err => {
        console.error('Erreur chargement alertes', err);
        this.isLoading.set(false);
      },
    });
  }
}
