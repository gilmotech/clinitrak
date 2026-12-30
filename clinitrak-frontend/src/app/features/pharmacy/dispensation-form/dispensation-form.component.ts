import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber, GdsSelect, GdsTextarea, GdsToastService,
} from '@gilmotech/design-system';
import { GtAlert, GtPageHeader } from '@gilmotech/design-system/app';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { PharmacyService } from '../../../core/services/pharmacy.service';
import { Dispensation, InvestigationalDrug } from '../../../core/models/pharmacy.model';

/**
 * Composant formulaire de dispensation de médicament à un patient.
 *
 * <p>Permet d'enregistrer un acte de dispensation avec sélection du médicament
 * (liste dynamique), du patient, du pharmacien et du prescripteur.
 *
 * <p>L'historique des dispensations du patient est automatiquement rechargé
 * 500 ms après chaque saisie du code patient (via debounce sur patientCode$ Subject).
 */
@Component({
  selector: 'app-dispensation-form',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    ReactiveFormsModule,
    GdsButton,
    GdsCard,
    GdsDatePicker,
    GdsIcon,
    GdsInput,
    GdsInputNumber,
    GdsSelect,
    GdsTable,
    GdsTableCell,
    GdsTextarea,
    GtAlert,
    GtPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Nouvelle dispensation" subtitle="Enregistrement d'un acte de dispensation">
        <a routerLink="/pharmacy" class="no-underline">
          <gds-button variant="secondary">
            <gds-icon gdsIconLeading name="chevron-left" [size]="18" />
            Retour
          </gds-button>
        </a>
      </gt-page-header>

      <!-- Formulaire -->
      <gds-card variant="outlined" padding="p-5">
        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="flex flex-col gap-4" novalidate>

          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <gds-input
              label="Code patient"
              required
              formControlName="patientCode"
              placeholder="Ex : PAT-001"
              [error]="errorOf('patientCode')"
            />

            <gds-input
              label="ID Étude"
              required
              formControlName="studyId"
              placeholder="UUID de l'étude"
              [error]="errorOf('studyId')"
            />

            <gds-select
              label="Médicament"
              formControlName="drugId"
              [options]="drugOptions()"
              optionLabel="label"
              optionValue="value"
              placeholder="Sélectionner un médicament"
              filter
              filterPlaceholder="Rechercher…"
              emptyMessage="Aucun médicament"
              [error]="errorOf('drugId')"
            />

            <gds-input label="Numéro de visite" formControlName="visitNumber" placeholder="Ex : V3" />

            <gds-date-picker
              label="Date de dispensation"
              formControlName="dispensationDate"
              locale="fr-FR"
              placeholder="jj/mm/aaaa"
              [max]="today"
              [error]="errorOf('dispensationDate')"
            />

            <gds-input-number
              label="Quantité"
              required
              formControlName="quantity"
              [min]="1"
              showButtons
              [error]="errorOf('quantity')"
            />

            <gds-input
              label="ID Pharmacien"
              required
              formControlName="pharmacistId"
              placeholder="UUID du pharmacien"
              [error]="errorOf('pharmacistId')"
            />

            <gds-input
              label="ID Prescripteur"
              required
              formControlName="prescriberId"
              placeholder="UUID du prescripteur"
              [error]="errorOf('prescriberId')"
            />
          </div>

          <gds-input
            label="Référence ordonnance"
            formControlName="prescription"
            placeholder="N° ordonnance ou référence"
          />

          <gds-textarea
            label="Notes"
            formControlName="notes"
            [rows]="3"
            placeholder="Observations, instructions particulières…"
          />

          <div class="flex justify-end">
            <gds-button type="submit" [disabled]="form.invalid || isSubmitting()" [loading]="isSubmitting()">
              <gds-icon gdsIconLeading name="check" [size]="18" />
              Enregistrer la dispensation
            </gds-button>
          </div>

          @if (submitSuccess()) {
            <gt-alert variant="success">Dispensation enregistrée avec succès.</gt-alert>
          }

        </form>
      </gds-card>

      <!-- Historique patient -->
      @if (patientHistory().length > 0) {
        <gds-card variant="outlined" padding="p-0">
          <div class="px-5 pt-5 pb-3">
            <h2 class="m-0 text-lg font-semibold text-ink">
              Dernières dispensations — {{ form.value.patientCode }}
            </h2>
            <p class="m-0 text-xs text-ink-soft">5 dernières</p>
          </div>
          <gds-table
            [value]="patientHistory()"
            [columns]="historyColumns"
            dataKey="id"
            size="sm"
            ariaLabel="Dernières dispensations du patient"
            emptyMessage="Aucune dispensation."
          >
            <ng-template gdsCell="drugName" let-row="row">
              <span class="font-medium text-ink">{{ row.drugName }}</span>
            </ng-template>
            <ng-template gdsCell="dispensationDate" let-row="row">
              <span class="text-xs">{{ row.dispensationDate | date:'dd/MM/yyyy' }}</span>
            </ng-template>
            <ng-template gdsCell="visitNumber" let-row="row">
              <span class="text-xs text-ink-soft">{{ row.visitNumber ?? '—' }}</span>
            </ng-template>
            <ng-template gdsCell="notes" let-row="row">
              <span class="text-xs text-ink-soft">{{ row.notes ?? '—' }}</span>
            </ng-template>
          </gds-table>
        </gds-card>
      }

    </div>
  `,
})
export class DispensationFormComponent implements OnInit {

  private readonly pharmacyService = inject(PharmacyService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(GdsToastService);

  /** Formulaire de dispensation. */
  protected readonly form = this.fb.group({
    patientCode:      ['', Validators.required],
    studyId:          ['', Validators.required],
    drugId:           ['', Validators.required],
    visitNumber:      [''],
    dispensationDate: [null as Date | null, Validators.required],
    quantity:         [1, [Validators.required, Validators.min(1)]],
    pharmacistId:     ['', Validators.required],
    prescriberId:     ['', Validators.required],
    prescription:     [''],
    notes:            [''],
  });

  /** Liste des médicaments disponibles. */
  protected readonly drugs = signal<InvestigationalDrug[]>([]);

  /** Options dropdown calculées depuis la liste des médicaments. */
  protected readonly drugOptions = signal<{ label: string; value: string }[]>([]);

  /** Historique des 5 dernières dispensations du patient. */
  protected readonly patientHistory = signal<Dispensation[]>([]);

  /** Indicateur de soumission en cours. */
  protected readonly isSubmitting = signal(false);

  /** Indicateur de succès après soumission. */
  protected readonly submitSuccess = signal(false);

  /** Colonnes du tableau d'historique. */
  protected readonly historyColumns: GdsTableColumn[] = [
    { field: 'drugName',         header: 'Médicament' },
    { field: 'dispensationDate', header: 'Date' },
    { field: 'quantity',         header: 'Qté', align: 'end' },
    { field: 'visitNumber',      header: 'Visite' },
    { field: 'notes',            header: 'Notes' },
  ];

  /** Date d'aujourd'hui pour la borne max du calendrier. */
  protected readonly today = new Date();

  // ─────────────────────────────────────────────────────────────

  constructor() {
    // Debounce sur valueChanges du champ patientCode pour charger l'historique
    this.form.get('patientCode')!.valueChanges
      .pipe(
        debounceTime(500),
        distinctUntilChanged(),
        filter((v): v is string => typeof v === 'string'),
        takeUntilDestroyed(),
      )
      .subscribe(code => {
        if (code.trim().length > 2) {
          this.loadPatientHistory(code.trim());
        } else {
          this.patientHistory.set([]);
        }
      });
  }

  ngOnInit(): void {
    this.loadDrugs();
  }

  /**
   * Charge la liste des médicaments disponibles pour le dropdown.
   */
  private loadDrugs(): void {
    this.pharmacyService.getDrugs().subscribe({
      next: drugs => {
        this.drugs.set(drugs);
        this.drugOptions.set(
          drugs.map(d => ({ label: `${d.drugName} (${d.formLabel})`, value: d.id })),
        );
      },
      error: err => {
        console.error('Erreur chargement médicaments', err);
        this.toast.error('Impossible de charger la liste des médicaments.');
      },
    });
  }

  /**
   * Charge les 5 dernières dispensations d'un patient donné.
   *
   * @param patientCode code anonymisé du patient
   */
  private loadPatientHistory(patientCode: string): void {
    this.pharmacyService.getDispensationsByPatient(patientCode).subscribe({
      next: list => this.patientHistory.set(list.slice(0, 5)),
      error: () => this.patientHistory.set([]),
    });
  }

  /**
   * Message d'erreur d'un champ obligatoire (affiché une fois le champ touché).
   *
   * @param name nom du contrôle
   * @returns message en français, ou chaîne vide
   */
  protected errorOf(
    name: 'patientCode' | 'studyId' | 'drugId' | 'dispensationDate' | 'quantity' | 'pharmacistId' | 'prescriberId',
  ): string {
    const c = this.form.controls[name];
    if (!c.touched || c.valid) return '';
    return c.errors?.['min'] ? 'La quantité doit être au moins 1.' : 'Ce champ est obligatoire.';
  }

  /** Date locale au format yyyy-MM-dd (sans passer par l'UTC, qui décale d'un jour à minuit local). */
  private toIsoDate(date: Date | null): string | null {
    if (!date) return null;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  /**
   * Soumet le formulaire de dispensation à l'API.
   */
  protected onSubmit(): void {
    if (this.form.invalid) return;
    this.isSubmitting.set(true);
    this.submitSuccess.set(false);

    const value = this.form.value;
    const payload: Record<string, unknown> = {
      patientCode:      value.patientCode,
      studyId:          value.studyId,
      drugId:           value.drugId,
      visitNumber:      value.visitNumber ?? null,
      dispensationDate: this.toIsoDate(value.dispensationDate as Date | null),
      quantity:         value.quantity,
      pharmacistId:     value.pharmacistId,
      prescriberId:     value.prescriberId,
      prescription:     value.prescription ?? null,
      notes:            value.notes ?? null,
    };

    this.pharmacyService.createDispensation(payload).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.submitSuccess.set(true);
        this.form.reset({ quantity: 1 });
        this.patientHistory.set([]);
      },
      error: err => {
        console.error('Erreur création dispensation', err);
        this.toast.error('Impossible d\'enregistrer la dispensation.');
        this.isSubmitting.set(false);
      },
    });
  }
}
