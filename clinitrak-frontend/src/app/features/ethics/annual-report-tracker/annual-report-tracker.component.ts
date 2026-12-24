import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, SlicePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  GdsBadge, GdsBadgeVariant, GdsButton, GdsCard, GdsIcon, GdsModal, GdsToastService,
} from '@gilmotech/design-system';
import { GtAlert, GtPageHeader, GtTooltip } from '@gilmotech/design-system/app';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { GdsTable, GdsTableCell, GdsTableColumn, GdsTableLazyEvent } from '@gilmotech/design-system/table';
import { EthicsService } from '../../../core/services/ethics.service';
import {
  ANNUAL_REPORT_STATUS_SEVERITY,
  AnnualReportResponse,
  AnnualReportStatus,
} from '../../../core/models/ethics.model';

/**
 * Composant de suivi des rapports annuels des études cliniques.
 *
 * <p>Affiche la liste paginée et triable des rapports annuels avec :
 * - indicateurs colorés selon l'échéance ({@link getDueDateClass})
 * - statut via gds-badge ({@link ANNUAL_REPORT_STATUS_SEVERITY})
 * - indicateurs de rappels envoyés (J-60, J-30, J-0)
 * - bouton "Marquer reçu" pour les rapports en attente ou en retard
 *
 * <p>Les données sont chargées via {@link EthicsService#getAnnualReports}.
 * La mise à jour de réception utilise {@link EthicsService#markReportReceived}.
 */
@Component({
  selector: 'app-annual-report-tracker',
  standalone: true,
  imports: [
    DatePipe,
    SlicePipe,
    FormsModule,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsDatePicker,
    GdsIcon,
    GdsModal,
    GdsTable,
    GdsTableCell,
    GtAlert,
    GtPageHeader,
    GtTooltip,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Rapports annuels" [subtitle]="totalRecords() + ' rapport(s) au total'">
        <gds-button variant="secondary" iconOnly ariaLabel="Recharger" gtTooltip="Recharger" (click)="loadReports()">
          <gds-icon name="refresh-cw" [size]="18" />
        </gds-button>
      </gt-page-header>

      <!-- Alertes -->
      @if (overdueCount() > 0 || dueSoonCount() > 0) {
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          @if (overdueCount() > 0) {
            <gt-alert variant="danger" [heading]="overdueCount() + ' rapport(s) en retard'">
              Des rappels doivent être envoyés immédiatement.
            </gt-alert>
          }
          @if (dueSoonCount() > 0) {
            <gt-alert variant="warning" [heading]="dueSoonCount() + ' rapport(s) dus dans 30 jours'">
              Vérifiez les rappels planifiés.
            </gt-alert>
          }
        </div>
      }

      <!-- Table -->
      <gds-card variant="outlined" padding="p-0">
        <gds-table
          [value]="reports()"
          [columns]="columns"
          lazy
          paginator
          [rows]="pageSize()"
          [totalRecords]="totalRecords()"
          [loading]="isLoading()"
          [rowsPerPageOptions]="[10, 20, 50]"
          dataKey="id"
          ariaLabel="Rapports annuels des études"
          emptyMessage="Aucun rapport annuel trouvé."
          rowsPerPageLabel="Lignes par page"
          paginationLabel="Pagination"
          firstPageLabel="Première page"
          previousPageLabel="Page précédente"
          nextPageLabel="Page suivante"
          lastPageLabel="Dernière page"
          pageLinkLabel="Page {page}"
          currentPageReportTemplate="{first} – {last} sur {totalRecords}"
          (lazyLoad)="onLazyLoad($event)"
        >
          <ng-template gdsCell="studyId" let-row="row">
            <span class="font-mono text-brand-700 text-xs">{{ row.studyId | slice:0:8 }}...</span>
          </ng-template>

          <ng-template gdsCell="reportYear" let-row="row">
            <span class="font-semibold text-ink">{{ row.reportYear }}</span>
          </ng-template>

          <ng-template gdsCell="dueDate" let-row="row">
            <span [class]="getDueDateClass(row)">
              {{ row.dueDate | date:'dd/MM/yyyy' }}
              @if (row.status !== AnnualReportStatus.RECEIVED && row.status !== AnnualReportStatus.REVIEWED && row.status !== AnnualReportStatus.WAIVED) {
                <span class="text-xs ml-1">({{ row.daysUntilDue > 0 ? 'J-' + row.daysUntilDue : 'J+' + (-row.daysUntilDue) }})</span>
              }
            </span>
          </ng-template>

          <ng-template gdsCell="receivedDate" let-row="row">
            <span class="text-sm text-ink-soft">{{ row.receivedDate ? (row.receivedDate | date:'dd/MM/yyyy') : '—' }}</span>
          </ng-template>

          <ng-template gdsCell="status" let-row="row">
            <gds-badge [variant]="getStatusVariant(row.status)" dot>{{ row.statusLabel }}</gds-badge>
          </ng-template>

          <ng-template gdsCell="reminders" let-row="row">
            <div class="flex justify-center gap-2">
                <span gtTooltip="Rappel J-60" class="inline-flex" [attr.aria-label]="'Rappel J-60 ' + (row.reminderSent60 ? 'envoyé' : 'non envoyé')">
                  @if (row.reminderSent60) {
                    <gds-icon name="check-circle" [size]="18" class="text-success" />
                  } @else {
                    <span class="w-[18px] h-[18px] rounded-full border-2 border-border inline-block"></span>
                  }
                </span>
                <span gtTooltip="Rappel J-30" class="inline-flex" [attr.aria-label]="'Rappel J-30 ' + (row.reminderSent30 ? 'envoyé' : 'non envoyé')">
                  @if (row.reminderSent30) {
                    <gds-icon name="check-circle" [size]="18" class="text-success" />
                  } @else {
                    <span class="w-[18px] h-[18px] rounded-full border-2 border-border inline-block"></span>
                  }
                </span>
                <span gtTooltip="Rappel J-0" class="inline-flex" [attr.aria-label]="'Rappel J-0 ' + (row.reminderSent0 ? 'envoyé' : 'non envoyé')">
                  @if (row.reminderSent0) {
                    <gds-icon name="check-circle" [size]="18" class="text-success" />
                  } @else {
                    <span class="w-[18px] h-[18px] rounded-full border-2 border-border inline-block"></span>
                  }
                </span>
            </div>
          </ng-template>

          <ng-template gdsCell="actions" let-row="row">
            @if (row.status === AnnualReportStatus.PENDING || row.status === AnnualReportStatus.OVERDUE) {
              <gds-button variant="ghost" size="sm" gtTooltip="Marquer le rapport comme reçu" (click)="openReceiveDialog(row)">
                <gds-icon gdsIconLeading name="inbox" [size]="16" />
                Marquer reçu
              </gds-button>
            } @else {
              <span class="text-ink-faint text-xs">—</span>
            }
          </ng-template>
        </gds-table>
      </gds-card>

    </div>

    <!-- Dialog "Marquer reçu" -->
    <gds-modal
      [open]="showReceiveDialog()"
      heading="Marquer le rapport comme reçu"
      size="sm"
      closeLabel="Fermer"
      (dismiss)="closeReceiveDialog()"
    >
      @if (selectedReport(); as report) {
        <div class="flex flex-col gap-4">
          <div class="bg-muted rounded-control p-3 text-sm flex flex-col gap-1 text-ink">
            <p><span class="font-medium">Étude :</span> <span class="font-mono">{{ report.studyId | slice:0:8 }}...</span></p>
            <p><span class="font-medium">Année :</span> {{ report.reportYear }}</p>
            <p><span class="font-medium">Échéance :</span> {{ report.dueDate | date:'dd/MM/yyyy' }}</p>
          </div>

          <gds-date-picker
            label="Date de réception"
            [required]="true"
            [(ngModel)]="receiveDate"
            [max]="today"
            locale="fr-BE"
            placeholder="JJ/MM/AAAA"
          />
        </div>
      }

      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="closeReceiveDialog()">Annuler</gds-button>
        <gds-button [loading]="isSaving()" [disabled]="!receiveDate || isSaving()" (click)="confirmReceived()">
          <gds-icon gdsIconLeading name="check" [size]="18" />
          Confirmer
        </gds-button>
      </div>
    </gds-modal>
  `,
})
export class AnnualReportTrackerComponent implements OnInit {

  private readonly ethicsService = inject(EthicsService);
  private readonly toasts = inject(GdsToastService);

  /** Expose l'enum AnnualReportStatus au template. */
  protected readonly AnnualReportStatus = AnnualReportStatus;

  /** Date du jour (borne max du calendrier de réception). */
  protected readonly today = new Date();

  // ─── État réactif ──────────────────────────────────────────
  /** Liste des rapports de la page courante. */
  protected readonly reports = signal<AnnualReportResponse[]>([]);
  /** Nombre total de rapports. */
  protected readonly totalRecords = signal(0);
  /** Nombre de rapports en retard. */
  protected readonly overdueCount = signal(0);
  /** Nombre de rapports dus dans les 30 prochains jours. */
  protected readonly dueSoonCount = signal(0);
  /** Indicateur de chargement. */
  protected readonly isLoading = signal(false);
  /** Indicateur de sauvegarde. */
  protected readonly isSaving = signal(false);
  /** Page courante (0-based). */
  private readonly currentPage = signal(0);
  /** Nombre d'éléments par page. */
  protected readonly pageSize = signal(20);

  /** Visibilité du dialog de réception. */
  protected readonly showReceiveDialog = signal(false);
  /** Rapport sélectionné pour marquage. */
  protected readonly selectedReport = signal<AnnualReportResponse | null>(null);
  /** Date de réception saisie dans le dialog. */
  protected receiveDate: Date | null = null;

  /** Colonnes du tableau des rapports annuels. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'studyId', header: 'Étude' },
    { field: 'reportYear', header: 'Année' },
    { field: 'dueDate', header: 'Date limite' },
    { field: 'receivedDate', header: 'Date réception' },
    { field: 'status', header: 'Statut' },
    { field: 'reminders', header: 'Rappels', align: 'center' },
    { field: 'actions', header: '', align: 'end' },
  ];

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadReports();
  }

  /**
   * Charge la page de rapports annuels depuis l'API.
   * Met également à jour les compteurs d'alertes.
   */
  protected loadReports(): void {
    this.isLoading.set(true);
    this.ethicsService.getAnnualReports(this.currentPage(), this.pageSize()).subscribe({
      next: (page) => {
        this.reports.set(page.content);
        this.totalRecords.set(page.totalElements);
        this.overdueCount.set(
          page.content.filter(r => r.status === AnnualReportStatus.OVERDUE).length,
        );
        this.dueSoonCount.set(
          page.content.filter(
            r => r.status === AnnualReportStatus.PENDING && r.daysUntilDue <= 30 && r.daysUntilDue >= 0,
          ).length,
        );
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement rapports annuels', err);
        this.toasts.error('Impossible de charger les rapports.');
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Ouvre le dialog de marquage "reçu" pour un rapport donné.
   *
   * @param report rapport annuel à marquer comme reçu
   */
  protected openReceiveDialog(report: AnnualReportResponse): void {
    this.selectedReport.set(report);
    this.receiveDate = new Date();
    this.showReceiveDialog.set(true);
  }

  /** Ferme le dialog et réinitialise l'état. */
  protected closeReceiveDialog(): void {
    this.showReceiveDialog.set(false);
    this.selectedReport.set(null);
    this.receiveDate = null;
  }

  /**
   * Confirme la réception du rapport et met à jour l'API.
   */
  protected confirmReceived(): void {
    const report = this.selectedReport();
    if (!report || !this.receiveDate) return;

    const receivedDate = this.isoDate(this.receiveDate);
    this.isSaving.set(true);
    this.ethicsService.markReportReceived(report.id, receivedDate).subscribe({
      next: (updated) => {
        this.reports.update(list => list.map(r => r.id === updated.id ? updated : r));
        this.toasts.success('Rapport marqué comme reçu.');
        this.isSaving.set(false);
        this.closeReceiveDialog();
        // Recalcul des compteurs
        this.overdueCount.set(this.reports().filter(r => r.status === AnnualReportStatus.OVERDUE).length);
        this.dueSoonCount.set(
          this.reports().filter(r => r.status === AnnualReportStatus.PENDING && r.daysUntilDue <= 30 && r.daysUntilDue >= 0).length,
        );
      },
      error: (err) => {
        console.error('Erreur marquage reçu', err);
        this.toasts.error('Impossible de mettre à jour le rapport.');
        this.isSaving.set(false);
      },
    });
  }

  /**
   * Gère les événements de chargement lazy de la table.
   *
   * @param event événement de chargement lazy de gds-table
   */
  protected onLazyLoad(event: GdsTableLazyEvent): void {
    const rows = event.rows || this.pageSize();
    const page = Math.floor(event.first / rows);
    this.currentPage.set(page);
    this.pageSize.set(rows);
    this.loadReports();
  }

  /**
   * Retourne les classes Tailwind pour colorier la date limite selon l'urgence.
   *
   * @param report rapport annuel
   * @returns classes CSS Tailwind
   */
  protected getDueDateClass(report: AnnualReportResponse): string {
    if (report.status === AnnualReportStatus.OVERDUE) {
      return 'text-danger font-bold text-sm';
    }
    if (
      report.status === AnnualReportStatus.PENDING &&
      report.daysUntilDue <= 30 &&
      report.daysUntilDue >= 0
    ) {
      return 'text-warning font-semibold text-sm';
    }
    return 'text-ink text-sm';
  }

  /**
   * Retourne la variante de badge pour un statut de rapport annuel.
   *
   * @param status clé du statut AnnualReportStatus
   * @returns variante de badge
   */
  protected getStatusVariant(status: string): GdsBadgeVariant {
    return ANNUAL_REPORT_STATUS_SEVERITY[status] ?? 'info';
  }

  /**
   * Formate un objet Date en chaîne ISO 8601 (yyyy-MM-dd).
   *
   * @param date objet Date
   * @returns chaîne ISO 8601
   */
  private isoDate(date: Date): string {
    const y   = date.getFullYear();
    const m   = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
