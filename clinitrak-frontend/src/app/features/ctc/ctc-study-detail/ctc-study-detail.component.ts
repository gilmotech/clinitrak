import { Component, computed, inject, input, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  GdsBadge, GdsButton, GdsCard, GdsIcon, GdsIconName, GdsSeverity, GdsSeverityLevel,
  GdsTab, GdsTabList, GdsTabPanel, GdsTabPanels, GdsTabs,
} from '@gilmotech/design-system';
import { GtPageHeader, GtSkeleton } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { CtcService } from '../../../core/services/ctc.service';
import {
  BadgeSeverity,
  CONTRACT_STATUS_SEVERITY,
  EVENT_STATUS_SEVERITY,
  FinancialContract,
  MonitoringVisit,
  QualityEvent,
  Severity,
  STATISTICS_STATUS_SEVERITY,
  StatisticsRequest,
  StudyTimeline,
  TimelineEvent,
  VISIT_STATUS_SEVERITY,
} from '../../../core/models/ctc.model';

/** Correspondance sévérité qualité CTC → niveau de gravité clinique du design system. */
const SEVERITY_LEVEL: Record<string, GdsSeverityLevel> = {
  [Severity.LOW]:      'mild',
  [Severity.MEDIUM]:   'moderate',
  [Severity.HIGH]:     'severe',
  [Severity.CRITICAL]: 'critical',
};

/**
 * Composant détail d'une étude dans le module CTC.
 *
 * <p>Affiche 5 onglets {@code gds-tabs} :
 * <ol>
 *   <li>Timeline — 5 derniers événements de l'étude</li>
 *   <li>Visites monitoring — visites filtrées par studyId</li>
 *   <li>Contrats financiers — contrats filtrés par studyId</li>
 *   <li>Qualité — événements qualité filtrés par studyId</li>
 *   <li>Statistiques — demandes filtrées par studyId</li>
 * </ol>
 *
 * <p>L'identifiant de l'étude est lu depuis les paramètres de la route active,
 * ou peut être passé via l'input signal {@link studyId}.
 */
@Component({
  selector: 'app-ctc-study-detail',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsIcon,
    GdsSeverity,
    GdsTab,
    GdsTabList,
    GdsTabPanel,
    GdsTabPanels,
    GdsTabs,
    GdsTable,
    GdsTableCell,
    GtPageHeader,
    GtSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Détail de l'étude" [subtitle]="effectiveStudyId()">
        <a routerLink="/ctc" class="no-underline">
          <gds-button variant="secondary">
            <gds-icon gdsIconLeading name="chevron-left" [size]="18" />
            Retour au CTC
          </gds-button>
        </a>
        <a [routerLink]="['/ctc/study', effectiveStudyId(), 'timeline']" class="no-underline">
          <gds-button variant="secondary">
            <gds-icon gdsIconLeading name="calendar" [size]="18" />
            Timeline complète
          </gds-button>
        </a>
      </gt-page-header>

      <gds-card variant="outlined">
        <gds-tabs value="timeline">
          <gds-tab-list ariaLabel="Rubriques de l'étude">
            <gds-tab value="timeline" icon="clock">Timeline</gds-tab>
            <gds-tab value="visits" icon="calendar" [count]="studyVisits().length">Visites monitoring</gds-tab>
            <gds-tab value="contracts" icon="file-text" [count]="studyContracts().length">Contrats financiers</gds-tab>
            <gds-tab value="quality" icon="triangle-alert" [count]="studyQualityEvents().length">Qualité</gds-tab>
            <gds-tab value="stats" icon="chart-line" [count]="studyStatsRequests().length">Statistiques</gds-tab>
          </gds-tab-list>

          <gds-tab-panels>

            <!-- Onglet 1 : Timeline -->
            <gds-tab-panel value="timeline">
              <div class="py-4">
                @if (isLoadingTimeline()) {
                  <div class="flex flex-col gap-3">
                    <gt-skeleton height="4rem" />
                    <gt-skeleton height="4rem" />
                    <gt-skeleton height="4rem" />
                  </div>
                } @else if (!timeline() || recentTimelineEvents().length === 0) {
                  <div class="flex flex-col items-center gap-2 py-8 text-center text-ink-faint">
                    <gds-icon name="calendar" [size]="28" />
                    <p class="text-sm">Aucun événement dans la timeline</p>
                  </div>
                } @else {
                  <ol class="m-0 list-none p-0">
                    @for (event of recentTimelineEvents(); track $index; let last = $last) {
                      <li class="relative flex gap-4 pb-4">
                        @if (!last) {
                          <span class="absolute left-4 top-8 bottom-0 -ml-px w-px bg-border" aria-hidden="true"></span>
                        }
                        <span class="z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white"
                              [class]="getTimelineMarkerClass(event)">
                          <gds-icon [name]="getTimelineIcon(event)" [size]="16" />
                        </span>
                        <div class="min-w-0 flex-1 rounded-card border border-border bg-surface p-3">
                          <p class="m-0 text-sm font-semibold text-ink">{{ event.title }}</p>
                          @if (event.description) {
                            <p class="m-0 mt-0.5 text-xs text-ink-soft">{{ event.description }}</p>
                          }
                          <p class="m-0 mt-1 text-xs text-ink-faint">
                            {{ event.eventDate | date:'dd/MM/yyyy' }} — {{ event.eventType }}
                          </p>
                        </div>
                      </li>
                    }
                  </ol>
                }
              </div>
            </gds-tab-panel>

            <!-- Onglet 2 : Visites monitoring -->
            <gds-tab-panel value="visits">
              <div class="py-4">
            <gds-table
              [value]="studyVisits()"
              [columns]="visitColumns"
              [loading]="isLoadingVisits()"
              size="sm"
              sortable
              ariaLabel="Visites de monitoring"
              emptyMessage="Aucune visite de monitoring pour cette étude"
            >
              <ng-template gdsCell="visitDate" let-row="row">
                <span class="whitespace-nowrap text-xs">{{ row.visitDate | date:'dd/MM/yyyy' }}</span>
              </ng-template>
              <ng-template gdsCell="status" let-row="row">
                <gds-badge [variant]="getVisitSeverity(row)" size="sm">{{ row.statusLabel }}</gds-badge>
              </ng-template>
            </gds-table>
              </div>
            </gds-tab-panel>

            <!-- Onglet 3 : Contrats financiers -->
            <gds-tab-panel value="contracts">
              <div class="py-4">
            <gds-table
              [value]="studyContracts()"
              [columns]="contractColumns"
              [loading]="isLoadingContracts()"
              size="sm"
              sortable
              ariaLabel="Contrats financiers"
              emptyMessage="Aucun contrat financier pour cette étude"
            >
              <ng-template gdsCell="contractDate" let-row="row">
                <span class="whitespace-nowrap text-xs">{{ row.contractDate | date:'dd/MM/yyyy' }}</span>
              </ng-template>
              <ng-template gdsCell="amount" let-row="row">
                <span class="whitespace-nowrap text-xs font-semibold">{{ row.amount | number:'1.2-2' }} {{ row.currencyLabel }}</span>
              </ng-template>
              <ng-template gdsCell="status" let-row="row">
                <gds-badge [variant]="getContractSeverity(row)" size="sm">{{ row.statusLabel }}</gds-badge>
              </ng-template>
            </gds-table>
              </div>
            </gds-tab-panel>

            <!-- Onglet 4 : Qualité -->
            <gds-tab-panel value="quality">
              <div class="py-4">
            <gds-table
              [value]="studyQualityEvents()"
              [columns]="qualityColumns"
              [loading]="isLoadingQuality()"
              size="sm"
              sortable
              ariaLabel="Événements qualité"
              emptyMessage="Aucun événement qualité pour cette étude"
            >
              <ng-template gdsCell="eventDate" let-row="row">
                <span class="whitespace-nowrap text-xs">{{ row.eventDate | date:'dd/MM/yyyy' }}</span>
              </ng-template>
              <ng-template gdsCell="severity" let-row="row">
                <gds-severity [level]="getSeverityLevel(row.severity)" [label]="row.severityLabel" size="sm" />
              </ng-template>
              <ng-template gdsCell="status" let-row="row">
                <gds-badge [variant]="getEventStatusSeverity(row)" size="sm">{{ row.statusLabel }}</gds-badge>
              </ng-template>
              <ng-template gdsCell="description" let-row="row">
                <span class="block max-w-[240px] truncate text-xs text-ink-soft" [title]="row.description">{{ row.description }}</span>
              </ng-template>
            </gds-table>
              </div>
            </gds-tab-panel>

            <!-- Onglet 5 : Statistiques -->
            <gds-tab-panel value="stats">
              <div class="py-4">
            <gds-table
              [value]="studyStatsRequests()"
              [columns]="statsColumns"
              [loading]="isLoadingStats()"
              size="sm"
              sortable
              ariaLabel="Demandes statistiques"
              emptyMessage="Aucune demande statistique pour cette étude"
            >
              <ng-template gdsCell="deadline" let-row="row">
                <span class="whitespace-nowrap text-xs">{{ row.deadline | date:'dd/MM/yyyy' }}</span>
              </ng-template>
              <ng-template gdsCell="status" let-row="row">
                <gds-badge [variant]="getStatsSeverity(row)" size="sm">{{ row.statusLabel }}</gds-badge>
              </ng-template>
            </gds-table>
              </div>
            </gds-tab-panel>

          </gds-tab-panels>
        </gds-tabs>
      </gds-card>

    </div>
  `,
})
export class CTCStudyDetailComponent implements OnInit {

  private readonly ctcService = inject(CtcService);
  private readonly route = inject(ActivatedRoute);

  /**
   * Identifiant de l'étude (optionnel via input signal, sinon lu depuis la route).
   */
  readonly studyId = input<string>('');

  /** Identifiant effectif de l'étude. */
  protected readonly effectiveStudyId = signal<string>('');

  // Données de chaque onglet
  protected readonly timeline          = signal<StudyTimeline | null>(null);
  protected readonly studyVisits       = signal<MonitoringVisit[]>([]);
  protected readonly studyContracts    = signal<FinancialContract[]>([]);
  protected readonly studyQualityEvents= signal<QualityEvent[]>([]);
  protected readonly studyStatsRequests= signal<StatisticsRequest[]>([]);

  // Indicateurs de chargement par onglet
  protected readonly isLoadingTimeline  = signal(false);
  protected readonly isLoadingVisits    = signal(false);
  protected readonly isLoadingContracts = signal(false);
  protected readonly isLoadingQuality   = signal(false);
  protected readonly isLoadingStats     = signal(false);

  /** Colonnes de l'onglet visites. */
  protected readonly visitColumns: GdsTableColumn[] = [
    { field: 'visitDate', header: 'Date', sortable: true },
    { field: 'visitTypeLabel', header: 'Type', sortable: true },
    { field: 'monitorName', header: 'CRA', sortable: true },
    { field: 'status', header: 'Statut' },
  ];

  /** Colonnes de l'onglet contrats. */
  protected readonly contractColumns: GdsTableColumn[] = [
    { field: 'contractTypeLabel', header: 'Type', sortable: true },
    { field: 'contractDate', header: 'Date', sortable: true },
    { field: 'amount', header: 'Montant', sortable: true, align: 'end' },
    { field: 'status', header: 'Statut' },
  ];

  /** Colonnes de l'onglet qualité. */
  protected readonly qualityColumns: GdsTableColumn[] = [
    { field: 'eventTypeLabel', header: 'Type', sortable: true },
    { field: 'eventDate', header: 'Date', sortable: true },
    { field: 'severity', header: 'Sévérité' },
    { field: 'status', header: 'Statut' },
    { field: 'description', header: 'Description' },
  ];

  /** Colonnes de l'onglet statistiques. */
  protected readonly statsColumns: GdsTableColumn[] = [
    { field: 'requestorName', header: 'Demandeur', sortable: true },
    { field: 'analysisTypeLabel', header: 'Type analyse', sortable: true },
    { field: 'dataFormatLabel', header: 'Format' },
    { field: 'deadline', header: 'Deadline', sortable: true },
    { field: 'status', header: 'Statut' },
  ];

  /** Les 5 derniers événements de la timeline. */
  protected readonly recentTimelineEvents = computed(() =>
    (this.timeline()?.events ?? []).slice(0, 5),
  );

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    const paramId = this.route.snapshot.paramMap.get('studyId');
    const id = this.studyId() || paramId || '';
    this.effectiveStudyId.set(id);
    if (id) {
      this.loadAllData(id);
    }
  }

  /**
   * Lance le chargement parallèle de toutes les données de l'étude.
   *
   * @param studyId identifiant UUID de l'étude
   */
  private loadAllData(studyId: string): void {
    this.loadTimeline(studyId);
    this.loadVisits(studyId);
    this.loadContracts(studyId);
    this.loadQualityEvents(studyId);
    this.loadStatsRequests(studyId);
  }

  /**
   * Charge la timeline de l'étude.
   *
   * @param studyId identifiant UUID de l'étude
   */
  private loadTimeline(studyId: string): void {
    this.isLoadingTimeline.set(true);
    this.ctcService.getStudyTimeline(studyId).subscribe({
      next: (data) => { this.timeline.set(data); this.isLoadingTimeline.set(false); },
      error: (err) => { console.error('Erreur timeline', err); this.isLoadingTimeline.set(false); },
    });
  }

  /**
   * Charge et filtre les visites de monitoring de l'étude.
   *
   * @param studyId identifiant UUID de l'étude
   */
  private loadVisits(studyId: string): void {
    this.isLoadingVisits.set(true);
    this.ctcService.getMonitoringVisits().subscribe({
      next: (data) => {
        this.studyVisits.set(data.filter(v => v.studyId === studyId));
        this.isLoadingVisits.set(false);
      },
      error: (err) => { console.error('Erreur visites', err); this.isLoadingVisits.set(false); },
    });
  }

  /**
   * Charge et filtre les contrats financiers de l'étude.
   *
   * @param studyId identifiant UUID de l'étude
   */
  private loadContracts(studyId: string): void {
    this.isLoadingContracts.set(true);
    this.ctcService.getFinancialContracts().subscribe({
      next: (data) => {
        this.studyContracts.set(data.filter(c => c.studyId === studyId));
        this.isLoadingContracts.set(false);
      },
      error: (err) => { console.error('Erreur contrats', err); this.isLoadingContracts.set(false); },
    });
  }

  /**
   * Charge et filtre les événements qualité de l'étude.
   *
   * @param studyId identifiant UUID de l'étude
   */
  private loadQualityEvents(studyId: string): void {
    this.isLoadingQuality.set(true);
    this.ctcService.getQualityEvents().subscribe({
      next: (data) => {
        this.studyQualityEvents.set(data.filter(e => e.studyId === studyId));
        this.isLoadingQuality.set(false);
      },
      error: (err) => { console.error('Erreur qualité', err); this.isLoadingQuality.set(false); },
    });
  }

  /**
   * Charge et filtre les demandes statistiques de l'étude.
   *
   * @param studyId identifiant UUID de l'étude
   */
  private loadStatsRequests(studyId: string): void {
    this.isLoadingStats.set(true);
    this.ctcService.getStatisticsRequests().subscribe({
      next: (data) => {
        this.studyStatsRequests.set(data.filter(r => r.studyId === studyId));
        this.isLoadingStats.set(false);
      },
      error: (err) => { console.error('Erreur statistiques', err); this.isLoadingStats.set(false); },
    });
  }

  // ─── Helpers d'affichage ────────────────────────────────────

  /**
   * Retourne l'icône du design system pour un événement de timeline.
   *
   * @param event événement de timeline
   * @returns nom d'icône du registre
   */
  protected getTimelineIcon(event: TimelineEvent): GdsIconName {
    const icons: Record<string, GdsIconName> = {
      DEVIATION: 'clipboard-list', SAE: 'triangle-alert',
      CAPA: 'check-circle', AUDIT: 'search',
      VISIT: 'calendar', CONTRACT: 'file-text', DESK: 'inbox',
    };
    return icons[event.eventType] ?? 'circle-dot';
  }

  /**
   * Retourne les classes (jetons du thème) du marqueur d'un événement de timeline.
   *
   * @param event événement de timeline
   * @returns classes Tailwind de fond
   */
  protected getTimelineMarkerClass(event: TimelineEvent): string {
    const bySeverity: Record<string, string> = {
      LOW: 'bg-success', MEDIUM: 'bg-warning', HIGH: 'bg-danger', CRITICAL: 'bg-accent-indigo',
    };
    if (event.severity && bySeverity[event.severity]) {
      return bySeverity[event.severity];
    }
    const defaults: Record<string, string> = {
      VISIT: 'bg-accent-blue', CONTRACT: 'bg-accent-green', DESK: 'bg-accent-indigo',
    };
    return defaults[event.eventType] ?? 'bg-ink-faint';
  }

  /**
   * Retourne le niveau de gravité clinique du design system pour une sévérité.
   *
   * @param severity valeur de sévérité
   * @returns niveau {@code gds-severity}
   */
  protected getSeverityLevel(severity: string): GdsSeverityLevel {
    return SEVERITY_LEVEL[severity] ?? 'unknown';
  }

  /**
   * Retourne la variante de badge pour le statut d'une visite.
   *
   * @param visit visite de monitoring
   * @returns variante de badge
   */
  protected getVisitSeverity(visit: MonitoringVisit): BadgeSeverity {
    return VISIT_STATUS_SEVERITY[visit.status] ?? 'info';
  }

  /**
   * Retourne la variante de badge pour le statut d'un contrat.
   *
   * @param contract contrat financier
   * @returns variante de badge
   */
  protected getContractSeverity(contract: FinancialContract): BadgeSeverity {
    return CONTRACT_STATUS_SEVERITY[contract.status] ?? 'info';
  }

  /**
   * Retourne la variante de badge pour le statut d'un événement qualité.
   *
   * @param event événement qualité
   * @returns variante de badge
   */
  protected getEventStatusSeverity(event: QualityEvent): BadgeSeverity {
    return EVENT_STATUS_SEVERITY[event.status] ?? 'info';
  }

  /**
   * Retourne la variante de badge pour le statut d'une demande statistique.
   *
   * @param req demande statistique
   * @returns variante de badge
   */
  protected getStatsSeverity(req: StatisticsRequest): BadgeSeverity {
    return STATISTICS_STATUS_SEVERITY[req.status] ?? 'info';
  }
}
