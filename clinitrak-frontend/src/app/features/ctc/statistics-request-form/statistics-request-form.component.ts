import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, SlicePipe } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { GdsBadge, GdsButton, GdsCard, GdsIcon, GdsInput, GdsModal, GdsSelect } from '@gilmotech/design-system';
import { GtPageHeader } from '@gilmotech/design-system/app';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { CtcService } from '../../../core/services/ctc.service';
import {
  ANALYSIS_TYPE_OPTIONS,
  BadgeSeverity,
  StatisticsRequest,
  STATISTICS_STATUS_SEVERITY,
} from '../../../core/models/ctc.model';

/** Options de format de données statistiques. */
const DATA_FORMAT_OPTIONS = [
  { label: 'SAS (.sas7bdat)',   value: 'SAS' },
  { label: 'SPSS (.sav)',       value: 'SPSS' },
  { label: 'R (.rds)',          value: 'R' },
  { label: 'CSV',               value: 'CSV' },
  { label: 'Excel (.xlsx)',     value: 'EXCEL' },
];

/**
 * Composant demandes d'analyse statistique CTC.
 *
 * <p>Affiche un tableau des demandes existantes et propose une modale de création.
 * Le statut est représenté par un {@code gds-badge} avec des variantes
 * issues de {@link STATISTICS_STATUS_SEVERITY}.
 */
@Component({
  selector: 'app-statistics-request-form',
  standalone: true,
  imports: [
    DatePipe,
    SlicePipe,
    ReactiveFormsModule,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsDatePicker,
    GdsIcon,
    GdsInput,
    GdsModal,
    GdsSelect,
    GdsTable,
    GdsTableCell,
    GtPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header
        heading="Demandes statistiques"
        [subtitle]="requests().length + ' demande(s) au total'"
      >
        <gds-button (click)="openCreateDialog()">
          <gds-icon gdsIconLeading name="plus" [size]="18" />
          Nouvelle demande
        </gds-button>
      </gt-page-header>

      <!-- Tableau -->
      <gds-card variant="outlined" padding="p-0">
        <gds-table
          [value]="requests()"
          [columns]="columns"
          [loading]="isLoading()"
          dataKey="id"
          paginator
          [rows]="15"
          [rowsPerPageOptions]="[15, 30, 50]"
          sortable
          size="sm"
          ariaLabel="Demandes statistiques"
          emptyMessage="Aucune demande statistique trouvée"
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
            <span class="font-mono text-xs text-ink-soft">{{ row.studyId | slice:0:8 }}…</span>
          </ng-template>
          <ng-template gdsCell="deadline" let-row="row">
            <span class="whitespace-nowrap text-xs" [class]="isDeadlineSoon(row.deadline) ? 'font-semibold text-warning' : 'text-ink-soft'">
              {{ row.deadline | date:'dd/MM/yyyy' }}
              @if (isDeadlineSoon(row.deadline)) { (échéance proche) }
            </span>
          </ng-template>
          <ng-template gdsCell="dataFormatLabel" let-row="row">
            <span class="text-xs text-ink-soft">{{ row.dataFormatLabel }}</span>
          </ng-template>
          <ng-template gdsCell="status" let-row="row">
            <gds-badge [variant]="getStatisticsStatusSeverity(row)" size="sm">{{ row.statusLabel }}</gds-badge>
          </ng-template>
          <ng-template gdsCell="deliveredDate" let-row="row">
            <span class="whitespace-nowrap text-xs text-ink-soft">
              {{ row.deliveredDate ? (row.deliveredDate | date:'dd/MM/yyyy') : '—' }}
            </span>
          </ng-template>
        </gds-table>
      </gds-card>

      <!-- Modale : Nouvelle demande statistique -->
      <gds-modal
        [open]="showCreateDialog()"
        heading="Nouvelle demande statistique"
        size="md"
        closeLabel="Fermer"
        (dismiss)="closeCreateDialog()"
      >
        <form [formGroup]="createForm" (ngSubmit)="submitCreate()" class="flex flex-col gap-4">
          <gds-input
            label="ID Étude"
            required
            formControlName="studyId"
            placeholder="UUID de l'étude"
            [error]="fieldError('studyId')"
          />
          <gds-input
            label="Demandeur"
            required
            formControlName="requestorName"
            placeholder="Nom du demandeur"
            [error]="fieldError('requestorName')"
          />
          <gds-date-picker
            label="Deadline"
            required
            formControlName="deadline"
            locale="fr-BE"
            placeholder="jj/mm/aaaa"
            [error]="fieldError('deadline')"
            clearLabel="Effacer la date"
            openCalendarLabel="Ouvrir le calendrier"
            closeCalendarLabel="Fermer le calendrier"
            panelLabel="Choisir une date"
            calendarLabel="Calendrier"
            previousLabel="Précédent"
            nextLabel="Suivant"
            todayActionLabel="Aujourd'hui"
            clearActionLabel="Effacer"
          />
          <gds-select
            label="Type d'analyse"
            required
            formControlName="analysisType"
            [options]="analysisTypeOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner le type"
            [error]="fieldError('analysisType')"
          />
          <gds-select
            label="Format des données"
            required
            formControlName="dataFormat"
            [options]="dataFormatOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner le format"
            [error]="fieldError('dataFormat')"
          />
        </form>

        <div gdsFooter class="flex justify-end gap-2">
          <gds-button variant="ghost" (click)="closeCreateDialog()">Annuler</gds-button>
          <gds-button [loading]="isSubmitting()" [disabled]="createForm.invalid || isSubmitting()" (click)="submitCreate()">
            <gds-icon gdsIconLeading name="check" [size]="18" />
            Soumettre la demande
          </gds-button>
        </div>
      </gds-modal>

    </div>
  `,
})
export class StatisticsRequestFormComponent implements OnInit {

  private readonly ctcService = inject(CtcService);
  private readonly fb = inject(FormBuilder);

  /** Liste des demandes statistiques. */
  protected readonly requests = signal<StatisticsRequest[]>([]);

  /** Indicateur de chargement. */
  protected readonly isLoading = signal(false);

  /** Indicateur de soumission. */
  protected readonly isSubmitting = signal(false);

  /** Visibilité de la modale de création. */
  protected readonly showCreateDialog = signal(false);

  /** Colonnes du tableau des demandes. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'studyId', header: 'Étude', sortable: true },
    { field: 'requestorName', header: 'Demandeur', sortable: true },
    { field: 'deadline', header: 'Deadline', sortable: true },
    { field: 'analysisTypeLabel', header: "Type d'analyse", sortable: true },
    { field: 'dataFormatLabel', header: 'Format' },
    { field: 'status', header: 'Statut', sortable: true },
    { field: 'deliveredDate', header: 'Date livraison', sortable: true },
  ];

  // Options de dropdowns
  protected readonly analysisTypeOptions = ANALYSIS_TYPE_OPTIONS;
  protected readonly dataFormatOptions = DATA_FORMAT_OPTIONS;

  /** Formulaire de création d'une demande statistique. */
  protected createForm = this.fb.group({
    studyId:       ['', Validators.required],
    requestorName: ['', Validators.required],
    deadline:      [null, Validators.required],
    analysisType:  [null, Validators.required],
    dataFormat:    [null, Validators.required],
  });

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadRequests();
  }

  /**
   * Charge la liste des demandes statistiques depuis l'API.
   */
  protected loadRequests(): void {
    this.isLoading.set(true);
    this.ctcService.getStatisticsRequests().subscribe({
      next: (data) => {
        this.requests.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement demandes statistiques', err);
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Ouvre la modale de création de demande statistique.
   */
  protected openCreateDialog(): void {
    this.createForm.reset();
    this.showCreateDialog.set(true);
  }

  /**
   * Ferme la modale de création.
   */
  protected closeCreateDialog(): void {
    this.showCreateDialog.set(false);
  }

  /**
   * Soumet la création d'une nouvelle demande statistique.
   */
  protected submitCreate(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }
    const raw = this.createForm.value;
    const payload: Partial<StatisticsRequest> = {
      studyId:       raw.studyId!,
      requestorName: raw.requestorName!,
      deadline:      this.formatDate(raw.deadline as unknown as Date),
      analysisType:  raw.analysisType!,
      dataFormat:    raw.dataFormat!,
    };
    this.isSubmitting.set(true);
    this.ctcService.createStatisticsRequest(payload).subscribe({
      next: (created) => {
        this.requests.update(list => [created, ...list]);
        this.showCreateDialog.set(false);
        this.isSubmitting.set(false);
      },
      error: (err) => {
        console.error('Erreur création demande statistique', err);
        this.isSubmitting.set(false);
      },
    });
  }

  /**
   * Retourne la variante de badge pour le statut d'une demande statistique.
   *
   * @param req demande statistique
   * @returns variante de badge
   */
  protected getStatisticsStatusSeverity(req: StatisticsRequest): BadgeSeverity {
    return STATISTICS_STATUS_SEVERITY[req.status] ?? 'info';
  }

  /**
   * Message d'erreur d'un champ du formulaire (vide tant que le champ n'a pas été touché).
   *
   * @param name nom du contrôle
   * @returns message d'erreur ou chaîne vide
   */
  protected fieldError(name: string): string {
    const c = this.createForm.get(name);
    return c?.invalid && c.touched ? 'Ce champ est obligatoire.' : '';
  }

  /**
   * Indique si la deadline d'une demande approche (dans moins de 7 jours).
   *
   * @param deadline date ISO 8601
   * @returns vrai si la deadline est dans moins de 7 jours
   */
  protected isDeadlineSoon(deadline: string): boolean {
    const diff = new Date(deadline).getTime() - Date.now();
    return diff > 0 && diff < 7 * 24 * 60 * 60 * 1000;
  }

  /**
   * Formate un objet Date en chaîne ISO 8601.
   *
   * @param date valeur issue du sélecteur de date
   * @returns chaîne yyyy-MM-dd
   */
  private formatDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
