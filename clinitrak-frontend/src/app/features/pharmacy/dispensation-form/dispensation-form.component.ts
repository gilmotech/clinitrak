import {
  Component,
  inject,
  OnInit,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { CalendarModule } from 'primeng/calendar';
import { CardModule } from 'primeng/card';
import { DropdownModule } from 'primeng/dropdown';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { InputTextareaModule } from 'primeng/inputtextarea';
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
    CommonModule,
    DatePipe,
    RouterLink,
    ReactiveFormsModule,
    ButtonModule,
    CalendarModule,
    CardModule,
    DropdownModule,
    InputNumberModule,
    InputTextModule,
    TableModule,
    InputTextareaModule,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="space-y-6">

      <!-- En-tête -->
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">Nouvelle dispensation</h2>
          <p class="text-sm text-gray-500 mt-1">Enregistrement d'un acte de dispensation</p>
        </div>
        <a
          routerLink="/pharmacy"
          class="p-button p-button-secondary inline-flex items-center gap-2"
        >
          <i class="pi pi-arrow-left"></i>
          <span>Retour</span>
        </a>
      </div>

      <!-- Formulaire -->
      <p-card styleClass="border border-gray-100">
        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="space-y-4">

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">

            <!-- Code patient -->
            <div>
              <label class="block text-sm font-medium mb-1">
                Code patient <span class="text-red-500">*</span>
              </label>
              <input
                pInputText
                formControlName="patientCode"
                placeholder="Ex : PAT-001"
                class="w-full"
              />
            </div>

            <!-- ID Étude -->
            <div>
              <label class="block text-sm font-medium mb-1">
                ID Étude <span class="text-red-500">*</span>
              </label>
              <input
                pInputText
                formControlName="studyId"
                placeholder="UUID de l'étude"
                class="w-full"
              />
            </div>

            <!-- Médicament -->
            <div>
              <label class="block text-sm font-medium mb-1">
                Médicament <span class="text-red-500">*</span>
              </label>
              <p-dropdown
                formControlName="drugId"
                [options]="drugOptions()"
                optionLabel="label"
                optionValue="value"
                placeholder="Sélectionner un médicament"
                [filter]="true"
                filterPlaceholder="Rechercher…"
                class="w-full"
              />
            </div>

            <!-- Numéro de visite -->
            <div>
              <label class="block text-sm font-medium mb-1">Numéro de visite</label>
              <input
                pInputText
                formControlName="visitNumber"
                placeholder="Ex : V3"
                class="w-full"
              />
            </div>

            <!-- Date de dispensation -->
            <div>
              <label class="block text-sm font-medium mb-1">
                Date de dispensation <span class="text-red-500">*</span>
              </label>
              <p-calendar
                formControlName="dispensationDate"
                dateFormat="dd/mm/yy"
                [showIcon]="true"
                [maxDate]="today"
                class="w-full"
              />
            </div>

            <!-- Quantité -->
            <div>
              <label class="block text-sm font-medium mb-1">
                Quantité <span class="text-red-500">*</span>
              </label>
              <p-inputNumber
                formControlName="quantity"
                [min]="1"
                [showButtons]="true"
                class="w-full"
              />
            </div>

            <!-- ID Pharmacien -->
            <div>
              <label class="block text-sm font-medium mb-1">
                ID Pharmacien <span class="text-red-500">*</span>
              </label>
              <input
                pInputText
                formControlName="pharmacistId"
                placeholder="UUID du pharmacien"
                class="w-full"
              />
            </div>

            <!-- ID Prescripteur -->
            <div>
              <label class="block text-sm font-medium mb-1">
                ID Prescripteur <span class="text-red-500">*</span>
              </label>
              <input
                pInputText
                formControlName="prescriberId"
                placeholder="UUID du prescripteur"
                class="w-full"
              />
            </div>

          </div>

          <!-- Prescription (référence) -->
          <div>
            <label class="block text-sm font-medium mb-1">Référence ordonnance</label>
            <input
              pInputText
              formControlName="prescription"
              placeholder="N° ordonnance ou référence"
              class="w-full"
            />
          </div>

          <!-- Notes -->
          <div>
            <label class="block text-sm font-medium mb-1">Notes</label>
            <textarea
              pTextarea
              formControlName="notes"
              rows="3"
              class="w-full"
              placeholder="Observations, instructions particulières…"
            ></textarea>
          </div>

          <!-- Bouton de soumission -->
          <div class="flex justify-end pt-2">
            <button
              pButton
              type="submit"
              label="Enregistrer la dispensation"
              icon="pi pi-check"
              [disabled]="form.invalid || isSubmitting()"
              [loading]="isSubmitting()"
            ></button>
          </div>

          <!-- Message de succès -->
          @if (submitSuccess()) {
            <div class="p-3 bg-green-50 border border-green-200 rounded flex items-center gap-2">
              <i class="pi pi-check-circle text-green-600"></i>
              <span class="text-sm text-green-700">Dispensation enregistrée avec succès.</span>
            </div>
          }

        </form>
      </p-card>

      <!-- Historique patient -->
      @if (patientHistory().length > 0) {
        <p-card styleClass="border border-blue-100">
          <ng-template pTemplate="header">
            <div class="px-4 pt-4">
              <h3 class="font-semibold text-gray-800">
                Dernières dispensations — {{ form.value.patientCode }}
              </h3>
              <p class="text-xs text-gray-500">5 dernières</p>
            </div>
          </ng-template>
          <p-table
            [value]="patientHistory()"
            styleClass="text-sm"
          >
            <ng-template pTemplate="header">
              <tr class="bg-gray-50">
                <th class="text-xs font-semibold text-gray-600">Médicament</th>
                <th class="text-xs font-semibold text-gray-600">Date</th>
                <th class="text-xs font-semibold text-gray-600 text-right">Qté</th>
                <th class="text-xs font-semibold text-gray-600">Visite</th>
                <th class="text-xs font-semibold text-gray-600">Notes</th>
              </tr>
            </ng-template>
            <ng-template pTemplate="body" let-d>
              <tr class="hover:bg-gray-50">
                <td class="px-3 py-2 font-medium">{{ d.drugName }}</td>
                <td class="px-3 py-2 text-xs">{{ d.dispensationDate | date:'dd/MM/yyyy' }}</td>
                <td class="px-3 py-2 text-right">{{ d.quantity }}</td>
                <td class="px-3 py-2 text-xs text-gray-500">{{ d.visitNumber ?? '—' }}</td>
                <td class="px-3 py-2 text-xs text-gray-500">{{ d.notes ?? '—' }}</td>
              </tr>
            </ng-template>
          </p-table>
        </p-card>
      }

    </div>
  `,
})
export class DispensationFormComponent implements OnInit {

  private readonly pharmacyService = inject(PharmacyService);
  private readonly fb = inject(FormBuilder);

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
      error: err => console.error('Erreur chargement médicaments', err),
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
      dispensationDate: (value.dispensationDate as Date | null)?.toISOString().slice(0, 10) ?? null,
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
        this.isSubmitting.set(false);
      },
    });
  }
}
