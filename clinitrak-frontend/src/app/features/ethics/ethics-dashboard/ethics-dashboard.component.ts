import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { EthicsService } from '../../../core/services/ethics.service';
import {
  DECISION_SEVERITY,
  MEETING_STATUS_SEVERITY,
  EthicsDashboardResponse,
} from '../../../core/models/ethics.model';

/**
 * Composant tableau de bord du Comité d'Éthique.
 *
 * <p>Affiche les indicateurs clés (KPIs), les derniers avis en attente,
 * la prochaine réunion planifiée et une alerte si des rapports annuels
 * sont en retard.
 *
 * <p>Les données sont récupérées via {@link EthicsService#getDashboard} au moment
 * de l'initialisation du composant.
 */
@Component({
  selector: 'app-ethics-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    RouterLink,
    ButtonModule,
    CardModule,
    MessageModule,
    TableModule,
    TagModule,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="space-y-6">

      <!-- En-tête -->
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">Comité d'Éthique</h2>
          <p class="text-sm text-gray-500 mt-1">Vue d'ensemble et indicateurs clés</p>
        </div>
        <p-button
          label="Nouvel avis CE"
          icon="pi pi-plus"
          routerLink="/ethics/reviews/new"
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
        <!-- KPI Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

          <!-- Avis en attente -->
          <div class="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm">
            <div class="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center shrink-0">
              <i class="pi pi-clock text-orange-500 text-xl"></i>
            </div>
            <div>
              <p class="text-3xl font-bold text-orange-600">{{ dashboard()!.pendingReviews }}</p>
              <p class="text-sm text-gray-600 mt-0.5">Avis en attente</p>
            </div>
          </div>

          <!-- Soumissions ce mois -->
          <div class="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm">
            <div class="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center shrink-0">
              <i class="pi pi-calendar text-blue-500 text-xl"></i>
            </div>
            <div>
              <p class="text-3xl font-bold text-blue-600">{{ dashboard()!.reviewsLastMonth }}</p>
              <p class="text-sm text-gray-600 mt-0.5">Soumissions ce mois</p>
            </div>
          </div>

          <!-- Rapports annuels dus -->
          <div class="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm">
            <div class="w-12 h-12 rounded-full flex items-center justify-center shrink-0"
                 [class]="dashboard()!.annualReportsDue > 0 ? 'bg-red-100' : 'bg-gray-100'">
              <i class="pi pi-file text-xl"
                 [class]="dashboard()!.annualReportsDue > 0 ? 'text-red-500' : 'text-gray-400'"></i>
            </div>
            <div>
              <p class="text-3xl font-bold"
                 [class]="dashboard()!.annualReportsDue > 0 ? 'text-red-600' : 'text-gray-700'">
                {{ dashboard()!.annualReportsDue }}
              </p>
              <p class="text-sm text-gray-600 mt-0.5">Rapports annuels dus</p>
            </div>
          </div>

          <!-- Prochaines réunions -->
          <div class="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm">
            <div class="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center shrink-0">
              <i class="pi pi-users text-green-500 text-xl"></i>
            </div>
            <div>
              <p class="text-3xl font-bold text-green-600">{{ dashboard()!.upcomingMeetings }}</p>
              <p class="text-sm text-gray-600 mt-0.5">Prochaines réunions</p>
            </div>
          </div>
        </div>

        <!-- Alerte rapports annuels en retard -->
        @if (dashboard()!.annualReportsOverdue > 0) {
          <div class="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center justify-between">
            <div class="flex items-center gap-3">
              <i class="pi pi-exclamation-triangle text-red-500 text-xl"></i>
              <span class="text-red-700 font-medium">
                {{ dashboard()!.annualReportsOverdue }} rapport(s) annuel(s) en retard
              </span>
            </div>
            <a routerLink="/ethics/annual-reports"
               class="text-red-600 underline text-sm font-semibold hover:text-red-800">
              Voir les rapports
            </a>
          </div>
        }

        <!-- Grille 2 colonnes : derniers avis + prochaine réunion -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">

          <!-- Derniers avis en attente -->
          <div class="bg-white rounded-xl border border-gray-200 shadow-sm">
            <div class="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <h3 class="font-semibold text-gray-800">Derniers avis en attente</h3>
              <a routerLink="/ethics/reviews"
                 class="text-blue-600 text-sm hover:underline">Voir tout</a>
            </div>

            @if (dashboard()!.recentPendingReviews.length === 0) {
              <div class="py-10 text-center text-gray-400">
                <i class="pi pi-check-circle text-3xl block mb-2"></i>
                <p class="text-sm">Aucun avis en attente</p>
              </div>
            } @else {
              <p-table
                [value]="dashboard()!.recentPendingReviews"
                [scrollable]="true"
                styleClass="text-sm"
              >
                <ng-template pTemplate="header">
                  <tr class="bg-gray-50">
                    <th class="font-semibold text-xs text-gray-600 px-3 py-2">N° CE</th>
                    <th class="font-semibold text-xs text-gray-600 px-3 py-2">Étude</th>
                    <th class="font-semibold text-xs text-gray-600 px-3 py-2">Type</th>
                    <th class="font-semibold text-xs text-gray-600 px-3 py-2">Soumission</th>
                    <th class="font-semibold text-xs text-gray-600 px-3 py-2">Rapporteur</th>
                  </tr>
                </ng-template>
                <ng-template pTemplate="body" let-review>
                  <tr class="hover:bg-gray-50">
                    <td class="px-3 py-2">
                      <a [routerLink]="['/ethics/reviews', review.id, 'decision']"
                         class="font-mono text-blue-600 hover:underline text-xs">
                        {{ review.ethicsNumber }}
                      </a>
                    </td>
                    <td class="px-3 py-2 text-xs text-gray-600 font-mono">
                      {{ review.studyId | slice:0:8 }}...
                    </td>
                    <td class="px-3 py-2 text-xs">{{ review.reviewTypeLabel }}</td>
                    <td class="px-3 py-2 text-xs">
                      {{ review.submissionDate | date:'dd/MM/yyyy' }}
                    </td>
                    <td class="px-3 py-2 text-xs text-gray-600">
                      {{ review.rapporteurName ?? '—' }}
                    </td>
                  </tr>
                </ng-template>
              </p-table>
            }
          </div>

          <!-- Prochaine réunion -->
          <div class="bg-white rounded-xl border border-gray-200 shadow-sm">
            <div class="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <h3 class="font-semibold text-gray-800">Prochaine réunion</h3>
              <a routerLink="/ethics/meetings"
                 class="text-blue-600 text-sm hover:underline">Calendrier</a>
            </div>

            @if (dashboard()!.nextMeeting) {
              <div class="p-5 space-y-4">
                <div class="flex items-start gap-3">
                  <div class="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center shrink-0">
                    <i class="pi pi-calendar text-blue-500"></i>
                  </div>
                  <div>
                    <p class="font-semibold text-gray-800">
                      {{ dashboard()!.nextMeeting!.meetingDate | date:'EEEE d MMMM yyyy':'':'fr' }}
                    </p>
                    @if (dashboard()!.nextMeeting!.meetingTime) {
                      <p class="text-sm text-gray-500">
                        à {{ dashboard()!.nextMeeting!.meetingTime }}
                      </p>
                    }
                  </div>
                </div>

                <div class="flex items-center gap-2 text-sm text-gray-600">
                  <i class="pi pi-map-marker text-gray-400"></i>
                  <span>{{ dashboard()!.nextMeeting!.location }}</span>
                </div>

                <div class="flex items-center gap-2">
                  <p-tag
                    [value]="dashboard()!.nextMeeting!.meetingTypeLabel"
                    [severity]="getMeetingStatusSeverity(dashboard()!.nextMeeting!.status)"
                  />
                  <p-tag
                    [value]="dashboard()!.nextMeeting!.statusLabel"
                    severity="info"
                  />
                </div>

                <p-button
                  label="Voir la réunion"
                  icon="pi pi-arrow-right"
                  iconPos="right"
                  severity="secondary"
                  size="small"
                  [routerLink]="['/ethics/meetings', dashboard()!.nextMeeting!.id]"
                  styleClass="w-full mt-2"
                />
              </div>
            } @else {
              <div class="py-10 text-center text-gray-400">
                <i class="pi pi-calendar text-3xl block mb-2"></i>
                <p class="text-sm">Aucune réunion planifiée</p>
                <p-button
                  label="Planifier une réunion"
                  icon="pi pi-plus"
                  severity="secondary"
                  size="small"
                  routerLink="/ethics/meetings"
                  styleClass="mt-3"
                />
              </div>
            }
          </div>
        </div>
      }

    </div>
  `,
})
export class EthicsDashboardComponent implements OnInit {

  private readonly ethicsService = inject(EthicsService);
  private readonly router = inject(Router);

  /** Données du tableau de bord CE, null pendant le chargement. */
  protected readonly dashboard = signal<EthicsDashboardResponse | null>(null);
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
    this.ethicsService.getDashboard().subscribe({
      next: (data) => {
        this.dashboard.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement dashboard CE', err);
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Retourne la severité PrimeNG Tag pour un statut de réunion donné.
   *
   * @param status clé du statut de réunion
   * @returns severité PrimeNG (info, warning, success, danger)
   */
  protected getMeetingStatusSeverity(status: string): 'success' | 'info' | 'secondary' | 'contrast' | 'warning' | 'danger' | undefined {
    return MEETING_STATUS_SEVERITY[status] ?? 'info';
  }

  /**
   * Retourne la severité PrimeNG Tag pour une décision CE donnée.
   *
   * @param decision clé de la décision
   * @returns severité PrimeNG
   */
  protected getDecisionSeverity(decision: string): 'success' | 'info' | 'secondary' | 'contrast' | 'warning' | 'danger' | undefined {
    return DECISION_SEVERITY[decision] ?? 'info';
  }
}
