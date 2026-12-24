import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, SlicePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { GdsBadge, GdsButton, GdsCard, GdsIcon, GdsIconName } from '@gilmotech/design-system';
import { GdsKpi } from '@gilmotech/design-system/charts';
import { GtAlert, GtPageHeader, GtSpinner } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { CtcService } from '../../../core/services/ctc.service';
import {
  BadgeSeverity,
  CTCDashboard,
  PRIORITY_SEVERITY,
  REQUEST_STATUS_SEVERITY,
  TrialDeskRequest,
} from '../../../core/models/ctc.model';

/**
 * Composant tableau de bord du module CTC (Clinical Trial Center).
 *
 * <p>Affiche les 5 KPI principaux (demandes en attente, visites planifiées,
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
    DatePipe,
    SlicePipe,
    RouterLink,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsIcon,
    GdsKpi,
    GdsTable,
    GdsTableCell,
    GtAlert,
    GtPageHeader,
    GtSpinner,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header
        heading="Centre de Thérapie Clinique (CTC)"
        subtitle="Vue d'ensemble et indicateurs clés"
      >
        <a routerLink="/ctc/desk-requests" class="no-underline">
          <gds-button>
            <gds-icon gdsIconLeading name="plus" [size]="18" />
            Nouvelle demande guichet
          </gds-button>
        </a>
      </gt-page-header>

      @if (isLoading()) {
        <div class="flex justify-center py-12">
          <gt-spinner [size]="40" label="Chargement du tableau de bord" />
        </div>
      }

      @if (!isLoading() && dashboard()) {

        <!-- Indicateurs clés -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          <gds-kpi label="Demandes en attente" icon="inbox" [value]="dashboard()!.pendingRequests" />
          <gds-kpi label="Visites planifiées" icon="calendar" [value]="dashboard()!.plannedVisits" />
          <gds-kpi label="Événements qualité ouverts" icon="alert-circle" [value]="dashboard()!.openQualityEvents" />
          <gds-kpi label="Événements critiques" icon="triangle-alert" [value]="dashboard()!.criticalEvents" />
          <gds-kpi label="Contrats actifs" icon="file-text" [value]="dashboard()!.activeContracts" />
        </div>

        <!-- Alerte événements critiques -->
        @if (dashboard()!.criticalEvents > 0) {
          <gt-alert variant="danger">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-medium">
                {{ dashboard()!.criticalEvents }} événement(s) qualité critique(s) en cours
              </span>
              <a routerLink="/ctc/quality" class="text-sm font-semibold text-accent-red underline">
                Voir les événements
              </a>
            </div>
          </gt-alert>
        }

        <!-- Liens vers les sous-modules -->
        <nav aria-label="Sous-modules du CTC" class="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          @for (m of modules; track m.link) {
            <a
              [routerLink]="m.link"
              class="flex flex-col items-center gap-2 rounded-card border border-border bg-surface p-4 text-ink no-underline
                     transition-colors hover:border-brand-600 hover:bg-brand-50"
            >
              <gds-icon [name]="m.icon" [size]="24" class="text-brand-700" />
              <span class="text-center text-xs font-medium">{{ m.label }}</span>
            </a>
          }
        </nav>

        <!-- Dernières demandes guichet -->
        <gds-card variant="outlined" padding="p-0">
          <div class="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 class="text-lg font-semibold text-ink">Dernières demandes guichet</h2>
            <a routerLink="/ctc/desk-requests" class="text-sm text-brand-700 hover:underline">Voir tout</a>
          </div>

          <div class="overflow-x-auto">
            <gds-table
              [value]="dashboard()!.recentRequests"
              [columns]="columns"
              dataKey="id"
              [sortable]="false"
              size="sm"
              ariaLabel="Dernières demandes guichet"
              emptyMessage="Aucune demande récente"
            >
              <ng-template gdsCell="studyId" let-req="row">
                <span class="font-mono text-xs text-ink-soft">{{ req.studyId | slice:0:8 }}...</span>
              </ng-template>
              <ng-template gdsCell="priorityLabel" let-req="row">
                <gds-badge [variant]="getPrioritySeverity(req)">{{ req.priorityLabel }}</gds-badge>
              </ng-template>
              <ng-template gdsCell="statusLabel" let-req="row">
                <gds-badge [variant]="getStatusSeverity(req)">{{ req.statusLabel }}</gds-badge>
              </ng-template>
              <ng-template gdsCell="requestDate" let-req="row">
                <span class="text-ink-soft">{{ req.requestDate | date:'dd/MM/yyyy' }}</span>
              </ng-template>
            </gds-table>
          </div>
        </gds-card>

      }

    </div>
  `,
})
export class CTCDashboardComponent implements OnInit {

  /** Colonnes du tableau des dernières demandes. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'studyId', header: 'Étude' },
    { field: 'requestorName', header: 'Demandeur' },
    { field: 'requestTypeLabel', header: 'Type' },
    { field: 'priorityLabel', header: 'Priorité' },
    { field: 'statusLabel', header: 'Statut' },
    { field: 'requestDate', header: 'Date' },
  ];

  /** Raccourcis vers les sous-modules du CTC. */
  protected readonly modules: { label: string; link: string; icon: GdsIconName }[] = [
    { label: 'Guichet', link: '/ctc/desk-requests', icon: 'inbox' },
    { label: 'Monitoring', link: '/ctc/monitoring', icon: 'map-pin' },
    { label: 'Financier', link: '/ctc/financials', icon: 'credit-card' },
    { label: 'Qualité', link: '/ctc/quality', icon: 'clipboard-list' },
    { label: 'Promoteur', link: '/ctc/sponsor-studies', icon: 'building-2' },
    { label: 'Statistiques', link: '/ctc/statistics', icon: 'chart-column' },
  ];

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
   * Retourne la variante de badge pour le statut d'une demande.
   *
   * @param req demande guichet
   * @returns variante de badge
   */
  protected getStatusSeverity(req: TrialDeskRequest): BadgeSeverity {
    return REQUEST_STATUS_SEVERITY[req.status] ?? 'info';
  }

  /**
   * Retourne la variante de badge pour la priorité d'une demande.
   *
   * @param req demande guichet
   * @returns variante de badge
   */
  protected getPrioritySeverity(req: TrialDeskRequest): BadgeSeverity {
    return PRIORITY_SEVERITY[req.priority] ?? 'info';
  }
}
