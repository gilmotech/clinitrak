import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { CtcService } from '../../../core/services/ctc.service';
import {
  CTCDashboard,
  PRIORITY_SEVERITY,
  REQUEST_STATUS_SEVERITY,
  TrialDeskRequest,
} from '../../../core/models/ctc.model';

/**
 * Composant tableau de bord du module CTC (Clinical Trial Center).
 *
 * <p>Affiche les 5 KPI cards principaux (demandes en attente, visites planifiées,
 * événements qualité ouverts, événements critiques, contrats actifs) ainsi qu'un
 * tableau des dernières demandes guichet avec liens vers chaque sous-module.
 *
 * <p>Les données sont récupérées via {@link CtcService#getDashboard} au moment
 * de l'initialisation du composant.
 */
@Component({
  selector: 'app-ctc-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    RouterLink,
    ButtonModule,
    CardModule,
    TableModule,
    TagModule,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="space-y-6">

      <!-- En-tête -->
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">Centre de Thérapie Clinique (CTC)</h2>
          <p class="text-sm text-gray-500 mt-1">Vue d'ensemble et indicateurs clés</p>
        </div>
        <p-button
          label="Nouvelle demande guichet"
          icon="pi pi-plus"
          routerLink="/ctc/desk-requests"
          severity="primary"
        />
      </div>

      <!-- Chargement -->
      @if (isLoading()) {
        <div class="flex justify-center py-12">
          <i class="pi pi-spin pi-spinner text-4xl text-blue-500"></i>
        </div>
      }

      @if (!isLoading() && dashboard()) {

        <!-- KPI Cards — 5 indicateurs -->
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">

          <!-- Demandes en attente -->
          <div class="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm">
            <div class="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center shrink-0">
              <i class="pi pi-inbox text-orange-500 text-xl"></i>
            </div>
            <div>
              <p class="text-3xl font-bold text-orange-600">{{ dashboard()!.pendingRequests }}</p>
              <p class="text-sm text-gray-600 mt-0.5">Demandes en attente</p>
            </div>
          </div>

          <!-- Visites planifiées -->
          <div class="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm">
            <div class="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center shrink-0">
              <i class="pi pi-calendar text-blue-500 text-xl"></i>
            </div>
            <div>
              <p class="text-3xl font-bold text-blue-600">{{ dashboard()!.plannedVisits }}</p>
              <p class="text-sm text-gray-600 mt-0.5">Visites planifiées</p>
            </div>
          </div>

          <!-- Événements qualité ouverts -->
          <div class="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm">
            <div class="w-12 h-12 bg-yellow-100 rounded-full flex items-center justify-center shrink-0">
              <i class="pi pi-exclamation-circle text-yellow-500 text-xl"></i>
            </div>
            <div>
              <p class="text-3xl font-bold text-yellow-600">{{ dashboard()!.openQualityEvents }}</p>
              <p class="text-sm text-gray-600 mt-0.5">Événements qualité ouverts</p>
            </div>
          </div>

          <!-- Événements critiques -->
          <div class="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm">
            <div class="w-12 h-12 rounded-full flex items-center justify-center shrink-0"
                 [class]="dashboard()!.criticalEvents > 0 ? 'bg-red-100' : 'bg-gray-100'">
              <i class="pi pi-exclamation-triangle text-xl"
                 [class]="dashboard()!.criticalEvents > 0 ? 'text-red-500' : 'text-gray-400'"></i>
            </div>
            <div>
              <p class="text-3xl font-bold"
                 [class]="dashboard()!.criticalEvents > 0 ? 'text-red-600' : 'text-gray-700'">
                {{ dashboard()!.criticalEvents }}
              </p>
              <p class="text-sm text-gray-600 mt-0.5">Événements critiques</p>
            </div>
          </div>

          <!-- Contrats actifs -->
          <div class="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm">
            <div class="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center shrink-0">
              <i class="pi pi-file-edit text-green-500 text-xl"></i>
            </div>
            <div>
              <p class="text-3xl font-bold text-green-600">{{ dashboard()!.activeContracts }}</p>
              <p class="text-sm text-gray-600 mt-0.5">Contrats actifs</p>
            </div>
          </div>

        </div>

        <!-- Alerte événements critiques -->
        @if (dashboard()!.criticalEvents > 0) {
          <div class="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center justify-between">
            <div class="flex items-center gap-3">
              <i class="pi pi-exclamation-triangle text-red-500 text-xl"></i>
              <span class="text-red-700 font-medium">
                {{ dashboard()!.criticalEvents }} événement(s) qualité critique(s) en cours
              </span>
            </div>
            <a routerLink="/ctc/quality"
               class="text-red-600 underline text-sm font-semibold hover:text-red-800">
              Voir les événements
            </a>
          </div>
        }

        <!-- Liens vers les sous-modules -->
        <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <a routerLink="/ctc/desk-requests"
             class="flex flex-col items-center gap-2 bg-white border border-gray-200
                    rounded-xl p-4 shadow-sm hover:border-blue-400 hover:shadow-md transition-all">
            <i class="pi pi-inbox text-2xl text-blue-500"></i>
            <span class="text-xs font-medium text-gray-700 text-center">Guichet</span>
          </a>
          <a routerLink="/ctc/monitoring"
             class="flex flex-col items-center gap-2 bg-white border border-gray-200
                    rounded-xl p-4 shadow-sm hover:border-blue-400 hover:shadow-md transition-all">
            <i class="pi pi-map text-2xl text-indigo-500"></i>
            <span class="text-xs font-medium text-gray-700 text-center">Monitoring</span>
          </a>
          <a routerLink="/ctc/financials"
             class="flex flex-col items-center gap-2 bg-white border border-gray-200
                    rounded-xl p-4 shadow-sm hover:border-blue-400 hover:shadow-md transition-all">
            <i class="pi pi-euro text-2xl text-green-500"></i>
            <span class="text-xs font-medium text-gray-700 text-center">Financier</span>
          </a>
          <a routerLink="/ctc/quality"
             class="flex flex-col items-center gap-2 bg-white border border-gray-200
                    rounded-xl p-4 shadow-sm hover:border-blue-400 hover:shadow-md transition-all">
            <i class="pi pi-shield text-2xl text-red-500"></i>
            <span class="text-xs font-medium text-gray-700 text-center">Qualité</span>
          </a>
          <a routerLink="/ctc/sponsor-studies"
             class="flex flex-col items-center gap-2 bg-white border border-gray-200
                    rounded-xl p-4 shadow-sm hover:border-blue-400 hover:shadow-md transition-all">
            <i class="pi pi-building text-2xl text-purple-500"></i>
            <span class="text-xs font-medium text-gray-700 text-center">Promoteur</span>
          </a>
          <a routerLink="/ctc/statistics"
             class="flex flex-col items-center gap-2 bg-white border border-gray-200
                    rounded-xl p-4 shadow-sm hover:border-blue-400 hover:shadow-md transition-all">
            <i class="pi pi-chart-bar text-2xl text-teal-500"></i>
            <span class="text-xs font-medium text-gray-700 text-center">Statistiques</span>
          </a>
        </div>

        <!-- Tableau des dernières demandes guichet -->
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm">
          <div class="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h3 class="font-semibold text-gray-800">Dernières demandes guichet</h3>
            <a routerLink="/ctc/desk-requests"
               class="text-blue-600 text-sm hover:underline">Voir tout</a>
          </div>

          @if (dashboard()!.recentRequests.length === 0) {
            <div class="py-10 text-center text-gray-400">
              <i class="pi pi-inbox text-3xl block mb-2"></i>
              <p class="text-sm">Aucune demande récente</p>
            </div>
          } @else {
            <p-table [value]="dashboard()!.recentRequests" styleClass="text-sm">
              <ng-template pTemplate="header">
                <tr class="bg-gray-50">
                  <th class="font-semibold text-xs text-gray-600 px-3 py-2">Étude</th>
                  <th class="font-semibold text-xs text-gray-600 px-3 py-2">Demandeur</th>
                  <th class="font-semibold text-xs text-gray-600 px-3 py-2">Type</th>
                  <th class="font-semibold text-xs text-gray-600 px-3 py-2">Priorité</th>
                  <th class="font-semibold text-xs text-gray-600 px-3 py-2">Statut</th>
                  <th class="font-semibold text-xs text-gray-600 px-3 py-2">Date</th>
                </tr>
              </ng-template>
              <ng-template pTemplate="body" let-req>
                <tr class="hover:bg-gray-50">
                  <td class="px-3 py-2 font-mono text-xs text-gray-600">
                    {{ req.studyId | slice:0:8 }}...
                  </td>
                  <td class="px-3 py-2 text-xs">{{ req.requestorName }}</td>
                  <td class="px-3 py-2 text-xs text-gray-600">{{ req.requestTypeLabel }}</td>
                  <td class="px-3 py-2">
                    <p-tag
                      [value]="req.priorityLabel"
                      [severity]="getPrioritySeverity(req)"
                    />
                  </td>
                  <td class="px-3 py-2">
                    <p-tag
                      [value]="req.statusLabel"
                      [severity]="getStatusSeverity(req)"
                    />
                  </td>
                  <td class="px-3 py-2 text-xs text-gray-500">
                    {{ req.requestDate | date:'dd/MM/yyyy' }}
                  </td>
                </tr>
              </ng-template>
            </p-table>
          }
        </div>

      }

    </div>
  `,
})
export class CTCDashboardComponent implements OnInit {

  private readonly ctcService = inject(CtcService);

  /** Données agrégées du dashboard CTC, null pendant le chargement. */
  protected readonly dashboard = signal<CTCDashboard | null>(null);

  /** Indicateur de chargement en cours. */
  protected readonly isLoading = signal(false);

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadDashboard();
  }

  /**
   * Charge les données agrégées du tableau de bord depuis l'API.
   */
  protected loadDashboard(): void {
    this.isLoading.set(true);
    this.ctcService.getDashboard().subscribe({
      next: (data) => {
        this.dashboard.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement dashboard CTC', err);
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Retourne la sévérité PrimeNG Tag pour le statut d'une demande.
   *
   * @param req demande guichet
   * @returns sévérité PrimeNG
   */
  protected getStatusSeverity(req: TrialDeskRequest): 'success' | 'info' | 'secondary' | 'contrast' | 'warning' | 'danger' | undefined {
    return REQUEST_STATUS_SEVERITY[req.status] ?? 'info';
  }

  /**
   * Retourne la sévérité PrimeNG Tag pour la priorité d'une demande.
   *
   * @param req demande guichet
   * @returns sévérité PrimeNG
   */
  protected getPrioritySeverity(req: TrialDeskRequest): 'success' | 'info' | 'secondary' | 'contrast' | 'warning' | 'danger' | undefined {
    return PRIORITY_SEVERITY[req.priority] ?? 'info';
  }
}
