import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';

import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CalendarModule } from 'primeng/calendar';
import { CardModule } from 'primeng/card';
import { DropdownModule } from 'primeng/dropdown';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { PharmacyService } from '../../../core/services/pharmacy.service';
import { InvestigationalDrug, StockImportResult } from '../../../core/models/pharmacy.model';

/**
 * Composant de réception de stock de médicaments.
 *
 * <p>Propose deux modes de saisie :
 * <ul>
 *   <li>Saisie manuelle via un formulaire ReactiveForm</li>
 *   <li>Import en masse via un fichier CSV ou XLSX</li>
 * </ul>
 *
 * <p>Les médicaments disponibles sont chargés au init pour alimenter
 * le dropdown de sélection.
 */
@Component({
  selector: 'app-stock-receipt',
  standalone: true,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    ButtonModule,
    CalendarModule,
    CardModule,
    DropdownModule,
    InputNumberModule,
    InputTextModule
],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="space-y-6">

      <!-- En-tête -->
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">Réception de stock</h2>
          <p class="text-sm text-gray-500 mt-1">Enregistrement d'un lot de médicaments reçu</p>
        </div>
        <a
          routerLink="/pharmacy/stocks"
          class="p-button p-button-secondary inline-flex items-center gap-2"
        >
          <i class="pi pi-arrow-left"></i>
          <span>Voir les stocks</span>
        </a>
      </div>

      <!-- Section 1 — Saisie manuelle -->
      <p-card header="Saisie manuelle" styleClass="border border-gray-100">
        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="space-y-4">

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">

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

            <!-- Numéro de lot -->
            <div>
              <label class="block text-sm font-medium mb-1">
                Numéro de lot <span class="text-red-500">*</span>
              </label>
              <input
                pInputText
                formControlName="batchNumber"
                placeholder="Ex : LOT-2026-001"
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

            <!-- Unité -->
            <div>
              <label class="block text-sm font-medium mb-1">
                Unité <span class="text-red-500">*</span>
              </label>
              <input
                pInputText
                formControlName="unit"
                placeholder="Ex : comprimés, mL, flacons"
                class="w-full"
              />
            </div>

            <!-- Date de réception -->
            <div>
              <label class="block text-sm font-medium mb-1">
                Date de réception <span class="text-red-500">*</span>
              </label>
              <p-calendar
                formControlName="receivedDate"
                dateFormat="dd/mm/yy"
                [showIcon]="true"
                [maxDate]="today"
                class="w-full"
              />
            </div>

            <!-- Date de péremption -->
            <div>
              <label class="block text-sm font-medium mb-1">
                Date de péremption <span class="text-red-500">*</span>
              </label>
              <p-calendar
                formControlName="expiryDate"
                dateFormat="dd/mm/yy"
                [showIcon]="true"
                class="w-full"
              />
            </div>

            <!-- Emplacement -->
            <div class="md:col-span-2">
              <label class="block text-sm font-medium mb-1">Emplacement</label>
              <input
                pInputText
                formControlName="location"
                placeholder="Ex : Armoire A, Réfrigérateur 2"
                class="w-full"
              />
            </div>

          </div>

          <!-- Bouton -->
          <div class="flex justify-end pt-2">
            <button
              pButton
              type="submit"
              label="Enregistrer la réception"
              icon="pi pi-check"
              [disabled]="form.invalid || isSubmitting()"
              [loading]="isSubmitting()"
            ></button>
          </div>

          <!-- Succès -->
          @if (submitSuccess()) {
            <div class="p-3 bg-green-50 border border-green-200 rounded flex items-center gap-2">
              <i class="pi pi-check-circle text-green-600"></i>
              <span class="text-sm text-green-700">Stock enregistré avec succès.</span>
            </div>
          }

        </form>
      </p-card>

      <!-- Section 2 — Import fichier -->
      <p-card header="Import CSV / XLSX" styleClass="border border-gray-100">
        <div class="mt-2 p-4 border border-dashed border-gray-300 rounded-lg">
          <p class="text-xs text-gray-500 mb-3">
            Format attendu : <code class="font-mono bg-gray-100 px-1 rounded">
              drugId, quantity, unit, receivedDate (YYYY-MM-DD), expiryDate (YYYY-MM-DD), batchNumber, location
            </code>
          </p>
          <input
            type="file"
            accept=".csv,.xlsx"
            (change)="onFileSelected($event)"
            class="block text-sm"
          />
          <button
            pButton
            label="Importer"
            icon="pi pi-upload"
            [disabled]="!selectedFile() || isImporting()"
            [loading]="isImporting()"
            (click)="importFile()"
            class="mt-3"
          ></button>

          @if (importResult()) {
            <div class="mt-3 p-3 bg-gray-50 rounded border border-gray-200">
              <p class="text-sm text-green-600 font-medium">
                <i class="pi pi-check-circle mr-1"></i>
                {{ importResult()!.imported }} ligne(s) importée(s)
              </p>
              @if (importResult()!.failed > 0) {
                <p class="text-sm text-red-600 mt-1 font-medium">
                  <i class="pi pi-times-circle mr-1"></i>
                  {{ importResult()!.failed }} échec(s)
                </p>
                @for (err of importResult()!.errors; track err) {
                  <p class="text-xs text-red-500 mt-0.5 pl-4">{{ err }}</p>
                }
              }
            </div>
          }
        </div>
      </p-card>

    </div>
  `,
})
export class StockReceiptComponent implements OnInit {

  private readonly pharmacyService = inject(PharmacyService);
  private readonly fb = inject(FormBuilder);

  /** Formulaire de réception manuelle. */
  protected readonly form = this.fb.group({
    drugId:       ['', Validators.required],
    batchNumber:  ['', Validators.required],
    quantity:     [1, [Validators.required, Validators.min(1)]],
    unit:         ['', Validators.required],
    receivedDate: [null as Date | null, Validators.required],
    expiryDate:   [null as Date | null, Validators.required],
    location:     [''],
  });

  /** Options dropdown des médicaments disponibles. */
  protected readonly drugOptions = signal<{ label: string; value: string }[]>([]);

  /** Fichier sélectionné pour l'import. */
  protected readonly selectedFile = signal<File | null>(null);

  /** Résultat du dernier import. */
  protected readonly importResult = signal<StockImportResult | null>(null);

  /** Indicateur d'import en cours. */
  protected readonly isImporting = signal(false);

  /** Indicateur de soumission manuelle en cours. */
  protected readonly isSubmitting = signal(false);

  /** Indicateur de succès après soumission manuelle. */
  protected readonly submitSuccess = signal(false);

  /** Date d'aujourd'hui pour la borne max du calendrier de réception. */
  protected readonly today = new Date();

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadDrugs();
  }

  /**
   * Charge la liste des médicaments pour alimenter le dropdown.
   */
  private loadDrugs(): void {
    this.pharmacyService.getDrugs().subscribe({
      next: (drugs: InvestigationalDrug[]) => {
        this.drugOptions.set(
          drugs.map(d => ({ label: `${d.drugName} (${d.formLabel})`, value: d.id })),
        );
      },
      error: err => console.error('Erreur chargement médicaments', err),
    });
  }

  /**
   * Soumet le formulaire de réception manuelle à l'API.
   */
  protected onSubmit(): void {
    if (this.form.invalid) return;
    this.isSubmitting.set(true);
    this.submitSuccess.set(false);

    const value = this.form.value;
    const payload: Record<string, unknown> = {
      drugId:       value.drugId,
      batchNumber:  value.batchNumber,
      quantity:     value.quantity,
      unit:         value.unit,
      receivedDate: (value.receivedDate as Date | null)?.toISOString().slice(0, 10) ?? null,
      expiryDate:   (value.expiryDate as Date | null)?.toISOString().slice(0, 10) ?? null,
      location:     value.location ?? null,
    };

    this.pharmacyService.receiveStock(payload).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.submitSuccess.set(true);
        this.form.reset({ quantity: 1 });
      },
      error: err => {
        console.error('Erreur réception stock', err);
        this.isSubmitting.set(false);
      },
    });
  }

  /**
   * Capture le fichier sélectionné par l'utilisateur.
   *
   * @param event événement change de l'input file natif
   */
  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) {
      this.selectedFile.set(input.files[0]);
      this.importResult.set(null);
    }
  }

  /**
   * Démarre l'import du fichier CSV/XLSX sélectionné.
   */
  protected importFile(): void {
    const file = this.selectedFile();
    if (!file) return;
    this.isImporting.set(true);
    this.importResult.set(null);
    this.pharmacyService.importStocksFromCsv(file).subscribe({
      next: result => {
        this.importResult.set(result);
        this.isImporting.set(false);
      },
      error: err => {
        console.error('Erreur import CSV', err);
        this.isImporting.set(false);
      },
    });
  }
}
