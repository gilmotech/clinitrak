import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DecimalPipe, SlicePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SystemRole } from '../../../core/models/user.model';
import { hasAnyRole } from '../../../core/store/auth.store';
import { FileDownloadService } from '../../../core/services/file-download.service';
import { GdsBadge, GdsButton, GdsCard, GdsIcon } from '@gilmotech/design-system';
import { GtAlert, GtPageHeader, GtTooltip } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { CtcService } from '../../../core/services/ctc.service';
import {
  BadgeSeverity,
  REGULATORY_STATUS_SEVERITY,
  SponsorStudy,
} from '../../../core/models/ctc.model';

/**
 * Composant tableau de bord des études dont le CUSL est promoteur.
 *
 * <p>Affiche pour chaque étude : l'ID étude, le statut réglementaire,
 * une barre de progression budget (budgetSpent / budgetTotal),
 * le PM et le nombre de CRA associés.
 *
 * <p>Le lien vers le détail d'une étude est disponible via le composant
 * {@link CTCStudyDetailComponent} (route {@code /ctc/study/:studyId}).
 */
@Component({
  selector: 'app-sponsor-study-dashboard',
  standalone: true,
  imports: [
    DecimalPipe,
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
    GtTooltip,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Études promoteur" subtitle="Études dont le CUSL est promoteur">
        @if (canExport()) {
          <gds-button variant="secondary" [loading]="isExporting()" (click)="exportExcel()">
            <gds-icon gdsIconLeading name="download" [size]="18" />
            Exporter (Excel)
          </gds-button>
        }
        @if (canCreate()) {
          <a routerLink="/ctc/sponsor-studies/new" class="no-underline">
            <gds-button>
              <gds-icon gdsIconLeading name="plus" [size]="18" />
              Nouvelle étude promoteur
            </gds-button>
          </a>
        }
        <a routerLink="/ctc" class="no-underline">
          <gds-button variant="secondary">
            <gds-icon gdsIconLeading name="chevron-left" [size]="18" />
            Voir le tableau de bord CTC
          </gds-button>
        </a>
      </gt-page-header>

      @if (exportError()) { <gt-alert variant="danger">{{ exportError() }}</gt-alert> }

      <gds-card variant="outlined" padding="p-0">
        <gds-table
          [value]="studies()"
          [columns]="columns"
          [loading]="isLoading()"
          dataKey="id"
          paginator
          [rows]="15"
          [rowsPerPageOptions]="[15, 30, 50]"
          sortable
          ariaLabel="Études promoteur"
          emptyMessage="Aucune étude promoteur trouvée"
          rowsPerPageLabel="Lignes par page"
          paginationLabel="Pagination"
          firstPageLabel="Première page"
          previousPageLabel="Page précédente"
          nextPageLabel="Page suivante"
          lastPageLabel="Dernière page"
          pageLinkLabel="Page {page}"
          currentPageReportTemplate="{first} – {last} sur {totalRecords}"
        >
          <ng-template gdsCell="studyId" let-row="row">
            <a [routerLink]="['/ctc/study', row.studyId]" class="font-mono text-xs text-brand-700 hover:underline">
              {{ row.studyId | slice:0:8 }}…
            </a>
          </ng-template>

          <ng-template gdsCell="regulatoryStatus" let-row="row">
            <gds-badge [variant]="getRegulatoryStatusSeverity(row)" size="sm">{{ row.regulatoryStatusLabel }}</gds-badge>
          </ng-template>

          <ng-template gdsCell="budgetTotal" let-row="row">
            @if (row.budgetTotal && row.budgetSpent !== undefined) {
              <div class="flex min-w-[160px] flex-col gap-1">
                <div class="flex justify-between text-xs text-ink-soft">
                  <span>{{ row.budgetSpent | number:'1.0-0' }} €</span>
                  <span>{{ row.budgetTotal | number:'1.0-0' }} €</span>
                </div>
                <div class="h-2 w-full overflow-hidden rounded-full bg-border" role="progressbar"
                     aria-label="Budget consommé" aria-valuemin="0" aria-valuemax="100"
                     [attr.aria-valuenow]="getBudgetPercent(row)">
                  <div class="h-full rounded-full transition-all" [class]="getBudgetBarClass(row)"
                       [style.width]="getBudgetPercent(row) + '%'"></div>
                </div>
                <p class="text-right text-xs text-ink-faint">{{ getBudgetPercent(row) | number:'1.0-1' }}&nbsp;%</p>
              </div>
            } @else {
              <span class="text-xs text-ink-faint">Non défini</span>
            }
          </ng-template>

          <ng-template gdsCell="projectManagerId" let-row="row">
            <span class="text-xs text-ink-soft">{{ row.projectManagerId ?? '—' }}</span>
          </ng-template>

          <ng-template gdsCell="craIds" let-row="row">
            <gds-badge variant="brand" size="sm">{{ row.craIds.length }}</gds-badge>
          </ng-template>

          <ng-template gdsCell="actions" let-row="row">
            <a [routerLink]="['/ctc/study', row.studyId]" class="no-underline">
              <gds-button variant="secondary" size="sm" iconOnly ariaLabel="Voir le détail" gtTooltip="Voir le détail">
                <gds-icon name="eye" [size]="16" />
              </gds-button>
            </a>
            @if (canCreate()) {
              <a [routerLink]="['/ctc/sponsor-studies', row.id]" class="no-underline">
                <gds-button variant="ghost" size="sm">Modifier</gds-button>
              </a>
            }
          </ng-template>
        </gds-table>
      </gds-card>

    </div>
  `,
})
export class SponsorStudyDashboardComponent implements OnInit {

  private readonly ctcService = inject(CtcService);
  private readonly downloads = inject(FileDownloadService);

  /** Création et modification d'un dossier : gestion CTC (aligné sur le serveur). */
  protected readonly canCreate = hasAnyRole(SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR);

  /** Export Excel : gestion CTC et super admin (aligné sur le serveur). */
  protected readonly canExport = hasAnyRole(SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.SUPER_ADMIN);

  /** Export en cours. */
  protected readonly isExporting = signal(false);

  /** Message d'erreur du dernier export, ou {@code null}. */
  protected readonly exportError = signal<string | null>(null);

  /** Liste des études promoteur. */
  protected readonly studies = signal<SponsorStudy[]>([]);

  /** Indicateur de chargement. */
  protected readonly isLoading = signal(false);

  /** Colonnes du tableau des études promoteur. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'studyId', header: 'ID Étude', sortable: true },
    { field: 'regulatoryStatus', header: 'Statut réglementaire', sortable: true },
    { field: 'budgetTotal', header: 'Budget', width: '220px' },
    { field: 'projectManagerId', header: 'PM', sortable: true },
    { field: 'craIds', header: 'Nb CRA', align: 'center' },
    { field: 'actions', header: '', align: 'end' },
  ];

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadStudies();
  }

  /** Télécharge l'export Excel des dossiers CTC. */
  protected exportExcel(): void {
    this.isExporting.set(true);
    this.exportError.set(null);
    this.ctcService.exportSponsorStudies().subscribe({
      next: (response) => {
        this.downloads.saveResponse(response, 'dossiers-ctc.xlsx');
        this.isExporting.set(false);
      },
      error: async (err) => {
        this.exportError.set(await this.downloads.errorDetail(err, 'Export impossible.'));
        this.isExporting.set(false);
      },
    });
  }

  /**
   * Charge la liste des études promoteur depuis l'API.
   */
  protected loadStudies(): void {
    this.isLoading.set(true);
    this.ctcService.getSponsorStudies().subscribe({
      next: (data) => {
        this.studies.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement études promoteur', err);
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Retourne le pourcentage du budget consommé (0–100, plafonné à 100).
   *
   * @param study étude promoteur
   * @returns pourcentage consommé
   */
  protected getBudgetPercent(study: SponsorStudy): number {
    if (!study.budgetTotal || !study.budgetSpent) return 0;
    return Math.min((study.budgetSpent / study.budgetTotal) * 100, 100);
  }

  /**
   * Retourne la classe CSS de la barre de budget selon le niveau de consommation.
   *
   * @param study étude promoteur
   * @returns classe Tailwind
   */
  protected getBudgetBarClass(study: SponsorStudy): string {
    const pct = this.getBudgetPercent(study);
    if (pct >= 90) return 'bg-danger';
    if (pct >= 70) return 'bg-warning';
    return 'bg-success';
  }

  /**
   * Retourne la variante de badge pour le statut réglementaire d'une étude.
   *
   * @param study étude promoteur
   * @returns variante de badge
   */
  protected getRegulatoryStatusSeverity(study: SponsorStudy): BadgeSeverity {
    return REGULATORY_STATUS_SEVERITY[study.regulatoryStatus] ?? 'info';
  }
}
