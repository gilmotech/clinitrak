import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';

import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { TagModule } from 'primeng/tag';
import { PharmacyService } from '../../../core/services/pharmacy.service';
import { PharmacyDashboard } from '../../../core/models/pharmacy.model';

/**
 * Composant tableau de bord du module Pharmacie.
 *
 * <p>Affiche les 6 KPIs principaux (médicaments, stocks disponibles, stocks faibles,
 * péremptions J-30, dispensations, levées d'aveugle ouvertes) ainsi que les alertes
 * urgentes et des liens rapides vers les sous-modules.
 *
 * <p>Les données sont chargées via {@link PharmacyService#getDashboard} au init.
 */
@Component({
  selector: 'app-pharmacy-dashboard',
  standalone: true,
  imports: [RouterLink, ButtonModule, CardModule, TagModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="space-y-6">

      <!-- En-tête -->
      <div>
        <h2 class="text-2xl font-bold text-gray-900">Pharmacie</h2>
        <p class="text-gray-500 mt-1">Gestion des médicaments expérimentaux</p>
      </div>

      <!-- KPIs -->
      <div class="grid grid-cols-2 lg:grid-cols-3 gap-4">
        @if (isLoading()) {
          @for (i of [1, 2, 3, 4, 5, 6]; track i) {
            <p-card styleClass="border border-gray-100">
              <div class="h-16 bg-gray-100 animate-pulse rounded"></div>
            </p-card>
          }
        } @else if (dashboard()) {
          <p-card styleClass="border border-gray-100">
            <p class="text-sm text-gray-500">Médicaments</p>
            <p class="text-3xl font-bold text-blue-600">{{ dashboard()!.totalDrugs }}</p>
          </p-card>

          <p-card styleClass="border border-gray-100">
            <p class="text-sm text-gray-500">Stocks disponibles</p>
            <p class="text-3xl font-bold text-green-600">{{ dashboard()!.availableStocks }}</p>
          </p-card>

          <p-card
            [styleClass]="dashboard()!.lowStockCount > 0
              ? 'border border-red-300 bg-red-50'
              : 'border border-gray-100'"
          >
            <p class="text-sm text-gray-500">Stocks faibles</p>
            <p
              [class]="dashboard()!.lowStockCount > 0
                ? 'text-3xl font-bold text-red-600'
                : 'text-3xl font-bold text-gray-900'"
            >{{ dashboard()!.lowStockCount }}</p>
          </p-card>

          <p-card styleClass="border border-gray-100">
            <p class="text-sm text-gray-500">Péremptions J-30</p>
            <p class="text-3xl font-bold text-amber-600">{{ dashboard()!.expiringIn30Days }}</p>
          </p-card>

          <p-card styleClass="border border-gray-100">
            <p class="text-sm text-gray-500">Dispenses</p>
            <p class="text-3xl font-bold text-gray-900">{{ dashboard()!.pendingDispensations }}</p>
          </p-card>

          <p-card
            [styleClass]="dashboard()!.openUnblindings > 0
              ? 'border border-orange-300'
              : 'border border-gray-100'"
          >
            <p class="text-sm text-gray-500">Levées aveugle</p>
            <p class="text-3xl font-bold text-orange-600">{{ dashboard()!.openUnblindings }}</p>
          </p-card>
        }
      </div>

      <!-- Alertes urgentes -->
      @if (dashboard()?.urgentAlerts?.length) {
        <p-card header="Alertes urgentes" styleClass="border border-red-200 bg-red-50">
          <div class="space-y-2">
            @for (alert of dashboard()!.urgentAlerts; track alert.drugName) {
              <div class="flex items-center gap-3 p-2 bg-white rounded border border-red-100">
                <i class="pi pi-exclamation-triangle text-red-500"></i>
                <div>
                  <p class="text-sm font-medium">{{ alert.drugName }} — {{ alert.typeLabel }}</p>
                  <p class="text-xs text-gray-500">{{ alert.detail }}</p>
                </div>
              </div>
            }
          </div>
        </p-card>
      }

      <!-- Liens rapides -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <a
          routerLink="/pharmacy/stocks"
          class="block p-4 bg-white border border-gray-200 rounded-lg hover:shadow-md transition-shadow text-center"
        >
          <i class="pi pi-box text-2xl text-blue-500"></i>
          <p class="mt-2 text-sm font-medium">Stocks</p>
        </a>
        <a
          routerLink="/pharmacy/dispensations"
          class="block p-4 bg-white border border-gray-200 rounded-lg hover:shadow-md transition-shadow text-center"
        >
          <i class="pi pi-send text-2xl text-green-500"></i>
          <p class="mt-2 text-sm font-medium">Dispensations</p>
        </a>
        <a
          routerLink="/pharmacy/alerts"
          class="block p-4 bg-white border border-gray-200 rounded-lg hover:shadow-md transition-shadow text-center"
        >
          <i class="pi pi-bell text-2xl text-amber-500"></i>
          <p class="mt-2 text-sm font-medium">Alertes</p>
        </a>
        <a
          routerLink="/pharmacy/emergency"
          class="block p-4 bg-white border border-red-200 rounded-lg hover:shadow-md transition-shadow text-center"
        >
          <i class="pi pi-lock-open text-2xl text-red-500"></i>
          <p class="mt-2 text-sm font-medium">Levée aveugle</p>
        </a>
      </div>

      <!-- Liens secondaires -->
      <div class="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <a
          routerLink="/pharmacy/receive"
          class="block p-4 bg-white border border-gray-200 rounded-lg hover:shadow-md transition-shadow text-center"
        >
          <i class="pi pi-download text-2xl text-indigo-500"></i>
          <p class="mt-2 text-sm font-medium">Réception stock</p>
        </a>
        <a
          routerLink="/pharmacy/reports"
          class="block p-4 bg-white border border-gray-200 rounded-lg hover:shadow-md transition-shadow text-center"
        >
          <i class="pi pi-file-pdf text-2xl text-red-500"></i>
          <p class="mt-2 text-sm font-medium">Rapports</p>
        </a>
      </div>

    </div>
  `,
})
export class PharmacyDashboardComponent implements OnInit {

  private readonly pharmacyService = inject(PharmacyService);

  /** Indicateur de chargement en cours. */
  protected readonly isLoading = signal(false);

  /** Données agrégées du dashboard pharmacie, null pendant le chargement. */
  protected readonly dashboard = signal<PharmacyDashboard | null>(null);

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadDashboard();
  }

  /**
   * Charge les données agrégées du tableau de bord depuis l'API.
   */
  private loadDashboard(): void {
    this.isLoading.set(true);
    this.pharmacyService.getDashboard().subscribe({
      next: d => {
        this.dashboard.set(d);
        this.isLoading.set(false);
      },
      error: err => {
        console.error('Erreur chargement dashboard pharmacie', err);
        this.isLoading.set(false);
      },
    });
  }
}
