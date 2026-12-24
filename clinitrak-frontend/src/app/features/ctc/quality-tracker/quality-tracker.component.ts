import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, SlicePipe } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, Validators } from '@angular/forms';
import {
  GdsBadge, GdsButton, GdsCard, GdsIcon, GdsInput, GdsModal, GdsSelect, GdsSeverity, GdsSeverityLevel, GdsTextarea,
} from '@gilmotech/design-system';
import { GtAlert, GtPageHeader } from '@gilmotech/design-system/app';
import { GdsKpi } from '@gilmotech/design-system/charts';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { CtcService } from '../../../core/services/ctc.service';
import {
  BadgeSeverity,
  EVENT_STATUS_SEVERITY,
  EVENT_TYPE_OPTIONS,
  EventStatus,
  EventType,
  QualityEvent,
  Severity,
  SEVERITY_OPTIONS,
} from '../../../core/models/ctc.model';

/** Correspondance sévérité qualité CTC → niveau de gravité clinique du design system. */
const SEVERITY_LEVEL: Record<Severity, GdsSeverityLevel> = {
  [Severity.LOW]:      'mild',
  [Severity.MEDIUM]:   'moderate',
  [Severity.HIGH]:     'severe',
  [Severity.CRITICAL]: 'critical',
};

/**
 * Composant suivi qualité CTC.
 *
 * <p>Affiche 4 indicateurs (événements ouverts, CAPA en cours, EIG, déviations),
 * un tableau filtrable des événements qualité et une modale de création.
 *
 * <p>Une alerte s'affiche si des événements critiques sont ouverts.
 * La sévérité est représentée par le composant {@code gds-severity} (libellé + couleur).
 */
@Component({
  selector: 'app-quality-tracker',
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
    GdsKpi,
    GdsModal,
    GdsSelect,
    GdsSeverity,
    GdsTable,
    GdsTableCell,
    GdsTextarea,
    GtAlert,
    GtPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Suivi qualité" subtitle="Déviations, EIG, CAPA et audits">
        <gds-button (click)="openCreateDialog()">
          <gds-icon gdsIconLeading name="plus" [size]="18" />
          Nouvel événement
        </gds-button>
      </gt-page-header>

      <!-- Alerte événements critiques -->
      @if (criticalEvents() > 0) {
        <gt-alert variant="danger" [heading]="criticalEvents() + ' événement(s) critique(s) ouvert(s)'">
          Une action immédiate est requise.
        </gt-alert>
      }

      <!-- Indicateurs -->
      <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <gds-kpi label="Événements ouverts" icon="alert-circle" [value]="openEventsCount()" [loading]="isLoading()" />
        <gds-kpi label="CAPA en cours" icon="check-circle" [value]="capaInProgress()" [loading]="isLoading()" />
        <gds-kpi label="EIG" icon="triangle-alert" [value]="saeCount()" [loading]="isLoading()" />
        <gds-kpi label="Déviations" icon="clipboard-list" [value]="deviationCount()" [loading]="isLoading()" />
      </div>

      <!-- Filtres -->
      <gds-card variant="outlined">
        <div class="flex flex-wrap items-end gap-4">
          <gds-select
            class="min-w-[220px]"
            label="Type d'événement"
            [options]="eventTypeOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Tous les types"
            clearable
            clearLabel="Effacer la sélection"
            [(ngModel)]="selectedEventType"
            (ngModelChange)="filterEventType.set($event ?? null)"
          />
          <gds-select
            class="min-w-[220px]"
            label="Sévérité"
            [options]="severityOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Toutes les sévérités"
            clearable
            clearLabel="Effacer la sélection"
            [(ngModel)]="selectedSeverity"
            (ngModelChange)="filterSeverity.set($event ?? null)"
          />
          <gds-button variant="secondary" size="sm" (click)="resetFilters()">
            <gds-icon gdsIconLeading name="x" [size]="16" />
            Réinitialiser
          </gds-button>
        </div>
      </gds-card>

      <!-- Tableau des événements qualité -->
      <gds-card variant="outlined" padding="p-0">
        <gds-table
          [value]="filteredEvents()"
          [columns]="columns"
          [loading]="isLoading()"
          dataKey="id"
          paginator
          [rows]="15"
          [rowsPerPageOptions]="[15, 30, 50]"
          sortable
          size="sm"
          ariaLabel="Événements qualité"
          emptyMessage="Aucun événement qualité trouvé"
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
          <ng-template gdsCell="closureDate" let-row="row">
            <span class="whitespace-nowrap text-xs text-ink-soft">
              {{ row.closureDate ? (row.closureDate | date:'dd/MM/yyyy') : '—' }}
            </span>
          </ng-template>
        </gds-table>
      </gds-card>

      <!-- Modale : Nouvel événement qualité -->
      <gds-modal
        [open]="showCreateDialog()"
        heading="Nouvel événement qualité"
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
          <gds-select
            label="Type d'événement"
            required
            formControlName="eventType"
            [options]="eventTypeOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner le type"
            [error]="fieldError('eventType')"
          />
          <gds-date-picker
            label="Date de l'événement"
            required
            formControlName="eventDate"
            locale="fr-BE"
            placeholder="jj/mm/aaaa"
            [error]="fieldError('eventDate')"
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
            label="Sévérité"
            required
            formControlName="severity"
            [options]="severityOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner la sévérité"
            [error]="fieldError('severity')"
          />
          <gds-textarea
            label="Description"
            required
            formControlName="description"
            [rows]="3"
            placeholder="Description de l'événement..."
            [error]="fieldError('description')"
          />
        </form>

        <div gdsFooter class="flex justify-end gap-2">
          <gds-button variant="ghost" (click)="closeCreateDialog()">Annuler</gds-button>
          <gds-button [loading]="isSubmitting()" [disabled]="createForm.invalid || isSubmitting()" (click)="submitCreate()">
            <gds-icon gdsIconLeading name="check" [size]="18" />
            Créer l'événement
          </gds-button>
        </div>
      </gds-modal>

    </div>
  `,
})
export class QualityTrackerComponent implements OnInit {

  private readonly ctcService = inject(CtcService);
  private readonly fb = inject(FormBuilder);

  /** Liste complète des événements qualité. */
  private readonly events = signal<QualityEvent[]>([]);

  /** Indicateur de chargement. */
  protected readonly isLoading = signal(false);

  /** Indicateur de soumission. */
  protected readonly isSubmitting = signal(false);

  /** Filtre actif sur le type d'événement. */
  protected readonly filterEventType = signal<EventType | null>(null);

  /** Filtre actif sur la sévérité. */
  protected readonly filterSeverity = signal<Severity | null>(null);

  /** Valeur liée au dropdown type (ngModel). */
  protected selectedEventType: EventType | null = null;

  /** Valeur liée au dropdown sévérité (ngModel). */
  protected selectedSeverity: Severity | null = null;

  /** Visibilité de la modale de création. */
  protected readonly showCreateDialog = signal(false);

  // Options
  protected readonly eventTypeOptions = EVENT_TYPE_OPTIONS;
  protected readonly severityOptions = SEVERITY_OPTIONS;

  /** Colonnes du tableau des événements qualité. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'studyId', header: 'Étude', sortable: true },
    { field: 'eventTypeLabel', header: 'Type', sortable: true },
    { field: 'eventDate', header: 'Date', sortable: true },
    { field: 'severity', header: 'Sévérité', sortable: true },
    { field: 'status', header: 'Statut', sortable: true },
    { field: 'description', header: 'Description' },
    { field: 'closureDate', header: 'Date clôture', sortable: true },
  ];

  /** Événements filtrés selon les signaux actifs. */
  protected readonly filteredEvents = computed(() => {
    let result = this.events();
    const type = this.filterEventType();
    const sev = this.filterSeverity();
    if (type) result = result.filter(e => e.eventType === type);
    if (sev)  result = result.filter(e => e.severity === sev);
    return result;
  });

  /** Nombre d'événements ouverts. */
  protected readonly openEventsCount = computed(() =>
    this.events().filter(e => e.status === EventStatus.OPEN || e.status === EventStatus.IN_PROGRESS).length,
  );

  /** Nombre de CAPA en cours. */
  protected readonly capaInProgress = computed(() =>
    this.events().filter(e => e.eventType === EventType.CAPA && e.status === EventStatus.IN_PROGRESS).length,
  );

  /** Nombre d'EIG. */
  protected readonly saeCount = computed(() =>
    this.events().filter(e => e.eventType === EventType.SAE).length,
  );

  /** Nombre de déviations. */
  protected readonly deviationCount = computed(() =>
    this.events().filter(e => e.eventType === EventType.DEVIATION).length,
  );

  /** Nombre d'événements critiques ouverts. */
  protected readonly criticalEvents = computed(() =>
    this.events().filter(e => e.severity === Severity.CRITICAL && e.status !== EventStatus.CLOSED && e.status !== EventStatus.CANCELLED).length,
  );

  /** Formulaire de création d'un événement qualité. */
  protected createForm = this.fb.group({
    studyId:     ['', Validators.required],
    eventType:   [null, Validators.required],
    eventDate:   [null, Validators.required],
    severity:    [null, Validators.required],
    description: ['', Validators.required],
  });

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadEvents();
  }

  /**
   * Charge la liste des événements qualité depuis l'API.
   */
  protected loadEvents(): void {
    this.isLoading.set(true);
    this.ctcService.getQualityEvents().subscribe({
      next: (data) => {
        this.events.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement événements qualité', err);
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Ouvre la modale de création d'événement qualité.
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
    this.filterEventType.set(null);
    this.filterSeverity.set(null);
    this.selectedEventType = null;
    this.selectedSeverity = null;
  }

  /**
   * Soumet la création d'un nouvel événement qualité.
   */
  protected submitCreate(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }
    const raw = this.createForm.value;
    const payload: Partial<QualityEvent> = {
      studyId:     raw.studyId!,
      eventType:   raw.eventType!,
      eventDate:   this.formatDate(raw.eventDate as unknown as Date),
      severity:    raw.severity!,
      description: raw.description!,
    };
    this.isSubmitting.set(true);
    this.ctcService.createQualityEvent(payload).subscribe({
      next: (created) => {
        this.events.update(list => [created, ...list]);
        this.showCreateDialog.set(false);
        this.isSubmitting.set(false);
      },
      error: (err) => {
        console.error('Erreur création événement qualité', err);
        this.isSubmitting.set(false);
      },
    });
  }

  /**
   * Retourne le niveau de gravité clinique du design system pour une sévérité.
   *
   * @param severity valeur de sévérité
   * @returns niveau {@code gds-severity}
   */
  protected getSeverityLevel(severity: Severity): GdsSeverityLevel {
    return SEVERITY_LEVEL[severity] ?? 'unknown';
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
