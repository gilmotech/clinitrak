import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, SlicePipe } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, Validators } from '@angular/forms';
import {
  GdsBadge, GdsButton, GdsCard, GdsIcon, GdsInput, GdsModal, GdsSelect,
} from '@gilmotech/design-system';
import { GtPageHeader } from '@gilmotech/design-system/app';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { CtcService } from '../../../core/services/ctc.service';
import {
  BadgeSeverity,
  MonitoringVisit,
  VISIT_STATUS_SEVERITY,
  VISIT_TYPE_OPTIONS,
  VisitStatus,
  VisitType,
} from '../../../core/models/ctc.model';

/** Options de statut pour le filtre. */
const VISIT_STATUS_OPTIONS = [
  { label: 'Planifiée',  value: VisitStatus.PLANNED },
  { label: 'Effectuée', value: VisitStatus.COMPLETED },
  { label: 'Annulée',   value: VisitStatus.CANCELLED },
];

/**
 * Composant plan de monitoring CTC.
 *
 * <p>Affiche un tableau de toutes les visites de monitoring avec possibilité
 * de filtrer par type et statut via des signals Angular et un computed.
 * Une modale permet de planifier une nouvelle visite.
 */
@Component({
  selector: 'app-monitoring-plan',
  standalone: true,
  imports: [
    DatePipe,
    SlicePipe,
    ReactiveFormsModule,
    FormsModule,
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
        heading="Plan de monitoring"
        [subtitle]="filteredVisits().length + ' visite(s) affichée(s)'"
      >
        <gds-button (click)="openCreateDialog()">
          <gds-icon gdsIconLeading name="plus" [size]="18" />
          Planifier une visite
        </gds-button>
      </gt-page-header>

      <!-- Filtres -->
      <gds-card variant="outlined">
        <div class="flex flex-wrap items-end gap-4">
          <gds-select
            class="min-w-[220px]"
            label="Type de visite"
            [options]="visitTypeOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Tous les types"
            clearable
            clearLabel="Effacer la sélection"
            [(ngModel)]="selectedType"
            (ngModelChange)="filterType.set($event ?? null)"
          />
          <gds-select
            class="min-w-[220px]"
            label="Statut"
            [options]="visitStatusOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Tous les statuts"
            clearable
            clearLabel="Effacer la sélection"
            [(ngModel)]="selectedStatus"
            (ngModelChange)="filterStatus.set($event ?? null)"
          />
          <gds-button variant="secondary" size="sm" (click)="resetFilters()">
            <gds-icon gdsIconLeading name="x" [size]="16" />
            Réinitialiser
          </gds-button>
        </div>
      </gds-card>

      <!-- Tableau -->
      <gds-card variant="outlined" padding="p-0">
        <gds-table
          [value]="filteredVisits()"
          [columns]="columns"
          [loading]="isLoading()"
          dataKey="id"
          paginator
          [rows]="15"
          [rowsPerPageOptions]="[15, 30, 50]"
          sortable
          size="sm"
          ariaLabel="Visites de monitoring"
          emptyMessage="Aucune visite de monitoring trouvée"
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
          <ng-template gdsCell="visitDate" let-row="row">
            <span class="whitespace-nowrap text-xs">{{ row.visitDate | date:'dd/MM/yyyy' }}</span>
          </ng-template>
          <ng-template gdsCell="status" let-row="row">
            <gds-badge [variant]="getVisitStatusSeverity(row)" size="sm">{{ row.statusLabel }}</gds-badge>
          </ng-template>
          <ng-template gdsCell="correctionDeadline" let-row="row">
            @if (row.correctionDeadline) {
              <span class="text-xs" [class]="isDeadlineExpired(row.correctionDeadline) ? 'font-semibold text-danger' : 'text-ink-soft'">
                {{ row.correctionDeadline | date:'dd/MM/yyyy' }}
                @if (isDeadlineExpired(row.correctionDeadline)) { (dépassée) }
              </span>
            } @else {
              <span class="text-ink-faint">—</span>
            }
          </ng-template>
          <ng-template gdsCell="findings" let-row="row">
            <span class="block max-w-[220px] truncate text-xs text-ink-soft" [title]="row.findings ?? ''">{{ row.findings ?? '—' }}</span>
          </ng-template>
        </gds-table>
      </gds-card>

      <!-- Modale : Planifier une visite -->
      <gds-modal
        [open]="showCreateDialog()"
        heading="Planifier une visite de monitoring"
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
          <gds-date-picker
            label="Date de visite"
            required
            formControlName="visitDate"
            locale="fr-BE"
            placeholder="jj/mm/aaaa"
            [error]="fieldError('visitDate')"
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
            label="Type de visite"
            required
            formControlName="visitType"
            [options]="visitTypeOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner le type"
            [error]="fieldError('visitType')"
          />
          <gds-input
            label="Nom du CRA"
            required
            formControlName="monitorName"
            placeholder="Nom du moniteur"
            [error]="fieldError('monitorName')"
          />
        </form>

        <div gdsFooter class="flex justify-end gap-2">
          <gds-button variant="ghost" (click)="closeCreateDialog()">Annuler</gds-button>
          <gds-button [loading]="isSubmitting()" [disabled]="createForm.invalid || isSubmitting()" (click)="submitCreate()">
            <gds-icon gdsIconLeading name="check" [size]="18" />
            Planifier
          </gds-button>
        </div>
      </gds-modal>

    </div>
  `,
})
export class MonitoringPlanComponent implements OnInit {

  private readonly ctcService = inject(CtcService);
  private readonly fb = inject(FormBuilder);

  /** Liste complète des visites de monitoring. */
  private readonly visits = signal<MonitoringVisit[]>([]);

  /** Indicateur de chargement. */
  protected readonly isLoading = signal(false);

  /** Indicateur de soumission. */
  protected readonly isSubmitting = signal(false);

  /** Filtre actif sur le type de visite. */
  protected readonly filterType = signal<VisitType | null>(null);

  /** Filtre actif sur le statut de visite. */
  protected readonly filterStatus = signal<VisitStatus | null>(null);

  /** Valeur liée au dropdown type (ngModel). */
  protected selectedType: VisitType | null = null;

  /** Valeur liée au dropdown statut (ngModel). */
  protected selectedStatus: VisitStatus | null = null;

  /** Visibilité de la modale de création. */
  protected readonly showCreateDialog = signal(false);

  // Options
  protected readonly visitTypeOptions = VISIT_TYPE_OPTIONS;
  protected readonly visitStatusOptions = VISIT_STATUS_OPTIONS;

  /** Colonnes du tableau des visites. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'studyId', header: 'Étude', sortable: true },
    { field: 'visitDate', header: 'Date', sortable: true },
    { field: 'visitTypeLabel', header: 'Type', sortable: true },
    { field: 'monitorName', header: 'CRA', sortable: true },
    { field: 'status', header: 'Statut', sortable: true },
    { field: 'correctionDeadline', header: 'Deadline correction', sortable: true },
    { field: 'findings', header: 'Findings' },
  ];

  /** Visites filtrées selon les signaux actifs. */
  protected readonly filteredVisits = computed(() => {
    let result = this.visits();
    const type = this.filterType();
    const status = this.filterStatus();
    if (type)   result = result.filter(v => v.visitType === type);
    if (status) result = result.filter(v => v.status === status);
    return result;
  });

  /** Formulaire de création d'une visite. */
  protected createForm = this.fb.group({
    studyId:     ['', Validators.required],
    visitDate:   [null, Validators.required],
    visitType:   [null, Validators.required],
    monitorName: ['', Validators.required],
  });

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadVisits();
  }

  /**
   * Charge la liste des visites de monitoring depuis l'API.
   */
  protected loadVisits(): void {
    this.isLoading.set(true);
    this.ctcService.getMonitoringVisits().subscribe({
      next: (data) => {
        this.visits.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement visites monitoring', err);
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Ouvre la modale de planification de visite.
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
   * Réinitialise tous les filtres.
   */
  protected resetFilters(): void {
    this.filterType.set(null);
    this.filterStatus.set(null);
    this.selectedType = null;
    this.selectedStatus = null;
  }

  /**
   * Soumet la création d'une nouvelle visite de monitoring.
   */
  protected submitCreate(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }
    const raw = this.createForm.value;
    const payload: Partial<MonitoringVisit> = {
      studyId:     raw.studyId!,
      visitDate:   this.formatDate(raw.visitDate as unknown as Date),
      visitType:   raw.visitType!,
      monitorName: raw.monitorName!,
    };
    this.isSubmitting.set(true);
    this.ctcService.createMonitoringVisit(payload).subscribe({
      next: (created) => {
        this.visits.update(list => [created, ...list]);
        this.showCreateDialog.set(false);
        this.isSubmitting.set(false);
      },
      error: (err) => {
        console.error('Erreur création visite monitoring', err);
        this.isSubmitting.set(false);
      },
    });
  }

  /**
   * Retourne la variante de badge pour le statut d'une visite.
   *
   * @param visit visite de monitoring
   * @returns variante de badge
   */
  protected getVisitStatusSeverity(visit: MonitoringVisit): BadgeSeverity {
    return VISIT_STATUS_SEVERITY[visit.status] ?? 'info';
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
   * Indique si une deadline de correction est expirée (avant aujourd'hui).
   *
   * @param deadline date ISO 8601
   * @returns vrai si la deadline est dépassée
   */
  protected isDeadlineExpired(deadline: string): boolean {
    return new Date(deadline) < new Date();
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
