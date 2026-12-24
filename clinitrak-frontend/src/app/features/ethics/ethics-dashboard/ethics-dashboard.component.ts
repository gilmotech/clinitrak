import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, SlicePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { GdsBadge, GdsBadgeVariant, GdsButton, GdsCard, GdsIcon } from '@gilmotech/design-system';
import { GtAlert, GtPageHeader, GtSpinner } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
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
    DatePipe,
    SlicePipe,
    RouterLink,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsIcon,
    GdsTable,
    GdsTableCell,
    GtAlert,
    GtPageHeader,
    GtSpinner,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Comité d'Éthique" subtitle="Vue d'ensemble et indicateurs clés">
        <a routerLink="/ethics/reviews/new" class="no-underline">
          <gds-button>
            <gds-icon gdsIconLeading name="plus" [size]="18" />
            Nouvel avis CE
          </gds-button>
        </a>
      </gt-page-header>

      @if (isLoading()) {
        <div class="flex justify-center py-12">
          <gt-spinner />
        </div>
      }

      @if (!isLoading() && dashboard(); as d) {
        <!-- Indicateurs -->
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

          <gds-card variant="outlined" padding="p-5">
            <div class="flex items-center gap-4">
              <div class="w-12 h-12 bg-accent-amber-soft text-accent-amber rounded-full flex items-center justify-center shrink-0">
                <gds-icon name="clock" [size]="22" />
              </div>
              <div>
                <p class="text-3xl font-bold text-ink">{{ d.pendingReviews }}</p>
                <p class="text-sm text-ink-soft mt-0.5">Avis en attente</p>
              </div>
            </div>
          </gds-card>

          <gds-card variant="outlined" padding="p-5">
            <div class="flex items-center gap-4">
              <div class="w-12 h-12 bg-accent-blue-soft text-accent-blue rounded-full flex items-center justify-center shrink-0">
                <gds-icon name="calendar" [size]="22" />
              </div>
              <div>
                <p class="text-3xl font-bold text-ink">{{ d.reviewsLastMonth }}</p>
                <p class="text-sm text-ink-soft mt-0.5">Soumissions ce mois</p>
              </div>
            </div>
          </gds-card>

          <gds-card variant="outlined" padding="p-5">
            <div class="flex items-center gap-4">
              <div class="w-12 h-12 rounded-full flex items-center justify-center shrink-0"
                   [class]="d.annualReportsDue > 0 ? 'bg-accent-red-soft text-accent-red' : 'bg-muted text-ink-faint'">
                <gds-icon name="file-text" [size]="22" />
              </div>
              <div>
                <p class="text-3xl font-bold text-ink">{{ d.annualReportsDue }}</p>
                <p class="text-sm text-ink-soft mt-0.5">Rapports annuels dus</p>
              </div>
            </div>
          </gds-card>

          <gds-card variant="outlined" padding="p-5">
            <div class="flex items-center gap-4">
              <div class="w-12 h-12 bg-accent-green-soft text-accent-green rounded-full flex items-center justify-center shrink-0">
                <gds-icon name="users" [size]="22" />
              </div>
              <div>
                <p class="text-3xl font-bold text-ink">{{ d.upcomingMeetings }}</p>
                <p class="text-sm text-ink-soft mt-0.5">Prochaines réunions</p>
              </div>
            </div>
          </gds-card>
        </div>

        <!-- Alerte rapports annuels en retard -->
        @if (d.annualReportsOverdue > 0) {
          <gt-alert variant="danger" heading="Rapports annuels en retard">
            <div class="flex items-center justify-between gap-4">
              <span>{{ d.annualReportsOverdue }} rapport(s) annuel(s) en retard</span>
              <a routerLink="/ethics/annual-reports" class="text-sm font-semibold underline">Voir les rapports</a>
            </div>
          </gt-alert>
        }

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">

          <!-- Derniers avis en attente -->
          <gds-card variant="outlined" padding="p-0">
            <div class="flex items-center justify-between px-5 py-4 border-b border-border">
              <h2 class="text-lg font-semibold text-ink">Derniers avis en attente</h2>
              <a routerLink="/ethics/reviews" class="text-sm text-brand-700 hover:underline">Voir tout</a>
            </div>

            <gds-table
              [value]="d.recentPendingReviews"
              [columns]="reviewColumns"
              dataKey="id"
              size="sm"
              [sortable]="false"
              ariaLabel="Derniers avis en attente"
              emptyMessage="Aucun avis en attente"
            >
              <ng-template gdsCell="ethicsNumber" let-row="row">
                <a [routerLink]="['/ethics/reviews', row.id, 'decision']"
                   class="font-mono text-brand-700 hover:underline text-xs whitespace-nowrap">{{ row.ethicsNumber }}</a>
              </ng-template>
              <ng-template gdsCell="studyId" let-row="row">
                <span class="font-mono text-xs text-ink-soft">{{ row.studyId | slice:0:8 }}...</span>
              </ng-template>
              <ng-template gdsCell="submissionDate" let-row="row">
                <span class="text-xs">{{ row.submissionDate | date:'dd/MM/yyyy' }}</span>
              </ng-template>
              <ng-template gdsCell="rapporteurName" let-row="row">
                <span class="text-xs text-ink-soft">{{ row.rapporteurName ?? '—' }}</span>
              </ng-template>
            </gds-table>
          </gds-card>

          <!-- Prochaine réunion -->
          <gds-card variant="outlined" padding="p-0">
            <div class="flex items-center justify-between px-5 py-4 border-b border-border">
              <h2 class="text-lg font-semibold text-ink">Prochaine réunion</h2>
              <a routerLink="/ethics/meetings" class="text-sm text-brand-700 hover:underline">Calendrier</a>
            </div>

            @if (d.nextMeeting; as m) {
              <div class="p-5 flex flex-col gap-4">
                <div class="flex items-start gap-3">
                  <div class="w-10 h-10 bg-accent-blue-soft text-accent-blue rounded-control flex items-center justify-center shrink-0">
                    <gds-icon name="calendar" [size]="20" />
                  </div>
                  <div>
                    <p class="font-semibold text-ink">{{ m.meetingDate | date:'EEEE d MMMM yyyy':'':'fr' }}</p>
                    @if (m.meetingTime) {
                      <p class="text-sm text-ink-soft">à {{ m.meetingTime }}</p>
                    }
                  </div>
                </div>

                <div class="flex items-center gap-2 text-sm text-ink-soft">
                  <gds-icon name="map-pin" [size]="16" />
                  <span>{{ m.location }}</span>
                </div>

                <div class="flex items-center gap-2">
                  <gds-badge variant="neutral">{{ m.meetingTypeLabel }}</gds-badge>
                  <gds-badge [variant]="getMeetingStatusVariant(m.status)" dot>{{ m.statusLabel }}</gds-badge>
                </div>

                <a [routerLink]="['/ethics/meetings', m.id]" class="no-underline">
                  <gds-button variant="secondary" size="sm" block>
                    Voir la réunion
                    <gds-icon gdsIconTrailing name="arrow-right" [size]="16" />
                  </gds-button>
                </a>
              </div>
            } @else {
              <div class="py-10 flex flex-col items-center gap-2 text-ink-faint">
                <gds-icon name="calendar" [size]="32" />
                <p class="text-sm">Aucune réunion planifiée</p>
                <a routerLink="/ethics/meetings" class="no-underline mt-2">
                  <gds-button variant="secondary" size="sm">
                    <gds-icon gdsIconLeading name="plus" [size]="16" />
                    Planifier une réunion
                  </gds-button>
                </a>
              </div>
            }
          </gds-card>
        </div>
      }

    </div>
  `,
})
export class EthicsDashboardComponent implements OnInit {

  private readonly ethicsService = inject(EthicsService);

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

  /** Colonnes du tableau des derniers avis en attente. */
  protected readonly reviewColumns: GdsTableColumn[] = [
    { field: 'ethicsNumber', header: 'N° CE' },
    { field: 'studyId', header: 'Étude' },
    { field: 'reviewTypeLabel', header: 'Type' },
    { field: 'submissionDate', header: 'Soumission' },
    { field: 'rapporteurName', header: 'Rapporteur' },
  ];

  /**
   * Retourne la variante de badge pour un statut de réunion donné.
   *
   * @param status clé du statut de réunion
   * @returns variante de badge
   */
  protected getMeetingStatusVariant(status: string): GdsBadgeVariant {
    return MEETING_STATUS_SEVERITY[status] ?? 'info';
  }

  /**
   * Retourne la variante de badge pour une décision CE donnée.
   *
   * @param decision clé de la décision
   * @returns variante de badge
   */
  protected getDecisionVariant(decision: string): GdsBadgeVariant {
    return DECISION_SEVERITY[decision] ?? 'info';
  }
}
