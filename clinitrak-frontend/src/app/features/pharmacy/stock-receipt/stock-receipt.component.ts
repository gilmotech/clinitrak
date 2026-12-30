import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber, GdsSelect, GdsToastService,
} from '@gilmotech/design-system';
import { GtAlert, GtPageHeader } from '@gilmotech/design-system/app';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { GdsFileDrop, GdsFileRejection } from '@gilmotech/design-system/file-drop';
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
    GdsButton,
    GdsCard,
    GdsDatePicker,
    GdsFileDrop,
    GdsIcon,
    GdsInput,
    GdsInputNumber,
    GdsSelect,
    GtAlert,
    GtPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Réception de stock" subtitle="Enregistrement d'un lot de médicaments reçu">
        <a routerLink="/pharmacy/stocks" class="no-underline">
          <gds-button variant="secondary">
            <gds-icon gdsIconLeading name="chevron-left" [size]="18" />
            Voir les stocks
          </gds-button>
        </a>
      </gt-page-header>

      <!-- Section 1 — Saisie manuelle -->
      <gds-card variant="outlined" padding="p-5">
        <h2 class="m-0 mb-4 text-lg font-semibold text-ink">Saisie manuelle</h2>
        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="flex flex-col gap-4" novalidate>

          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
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

            <gds-input
              label="Numéro de lot"
              required
              formControlName="batchNumber"
              placeholder="Ex : LOT-2026-001"
              [error]="errorOf('batchNumber')"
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
              label="Unité"
              required
              formControlName="unit"
              placeholder="Ex : comprimés, mL, flacons"
              [error]="errorOf('unit')"
            />

            <gds-date-picker
              label="Date de réception"
              formControlName="receivedDate"
              locale="fr-FR"
              placeholder="jj/mm/aaaa"
              [max]="today"
              [error]="errorOf('receivedDate')"
            />

            <gds-date-picker
              label="Date de péremption"
              formControlName="expiryDate"
              locale="fr-FR"
              placeholder="jj/mm/aaaa"
              [error]="errorOf('expiryDate')"
            />

            <div class="md:col-span-2">
              <gds-input
                label="Emplacement"
                formControlName="location"
                placeholder="Ex : Armoire A, Réfrigérateur 2"
              />
            </div>
          </div>

          <div class="flex justify-end">
            <gds-button type="submit" [disabled]="form.invalid || isSubmitting()" [loading]="isSubmitting()">
              <gds-icon gdsIconLeading name="check" [size]="18" />
              Enregistrer la réception
            </gds-button>
          </div>

          @if (submitSuccess()) {
            <gt-alert variant="success">Stock enregistré avec succès.</gt-alert>
          }

        </form>
      </gds-card>

      <!-- Section 2 — Import fichier -->
      <gds-card variant="outlined" padding="p-5">
        <h2 class="m-0 mb-4 text-lg font-semibold text-ink">Import CSV / XLSX</h2>
        <div class="flex flex-col gap-3">
          <p class="m-0 text-xs text-ink-soft">
            Format attendu :
            <code class="rounded-control bg-muted px-1 font-mono text-ink">
              drugId, quantity, unit, receivedDate (YYYY-MM-DD), expiryDate (YYYY-MM-DD), batchNumber, location
            </code>
          </p>

          <gds-file-drop
            accept=".csv,.xlsx"
            icon="file-text"
            label="Déposez votre fichier CSV ou XLSX ici"
            dropLabel="Déposez pour ajouter"
            browseLabel="Parcourir"
            hint="Un seul fichier à la fois"
            wrongTypeMessage="{name} : ce type de fichier n'est pas accepté."
            tooLargeMessage="{name} : fichier plus grand que {max}."
            tooManyMessage="{name} : {max} fichier(s) maximum à la fois."
            [loading]="isImporting()"
            (files)="onFilesSelected($event)"
            (rejected)="onFilesRejected($event)"
          />

          @if (selectedFile(); as file) {
            <p class="m-0 flex items-center gap-2 text-sm text-ink">
              <gds-icon name="file-text" [size]="16" class="text-ink-soft" aria-hidden="true" />
              {{ file.name }}
            </p>
          }

          <div>
            <gds-button [disabled]="!selectedFile() || isImporting()" [loading]="isImporting()" (click)="importFile()">
              <gds-icon gdsIconLeading name="upload" [size]="18" />
              Importer
            </gds-button>
          </div>

          @if (importResult(); as result) {
            <div class="rounded-control border border-border bg-muted p-3" role="status">
              <p class="m-0 flex items-center gap-1 text-sm font-medium text-success">
                <gds-icon name="check-circle" [size]="16" aria-hidden="true" />
                {{ result.imported }} ligne(s) importée(s)
              </p>
              @if (result.failed > 0) {
                <p class="m-0 mt-1 flex items-center gap-1 text-sm font-medium text-danger">
                  <gds-icon name="x" [size]="16" aria-hidden="true" />
                  {{ result.failed }} échec(s)
                </p>
                @for (err of result.errors; track err) {
                  <p class="m-0 mt-0.5 pl-5 text-xs text-danger">{{ err }}</p>
                }
              }
            </div>
          }
        </div>
      </gds-card>

    </div>
  `,
})
export class StockReceiptComponent implements OnInit {

  private readonly pharmacyService = inject(PharmacyService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(GdsToastService);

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
        this.studyByDrug = new Map(drugs.map(d => [d.id, d.studyId]));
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

  /** Étude de chaque médicament (l'API de réception exige `studyId`, déduit du médicament choisi). */
  private studyByDrug = new Map<string, string>();

  /** Date locale au format yyyy-MM-dd (sans passer par l'UTC, qui décale d'un jour à minuit local). */
  private toIsoDate(date: Date | null): string | null {
    if (!date) return null;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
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
      studyId:      this.studyByDrug.get(value.drugId as string) ?? null,
      batchNumber:  value.batchNumber,
      quantity:     value.quantity,
      unit:         value.unit,
      receivedDate: this.toIsoDate(value.receivedDate as Date | null),
      expiryDate:   this.toIsoDate(value.expiryDate as Date | null),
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
        this.toast.error('Impossible d\'enregistrer la réception.');
        this.isSubmitting.set(false);
      },
    });
  }

  /**
   * Message d'erreur d'un champ du formulaire (affiché une fois le champ touché).
   *
   * @param name nom du contrôle
   * @returns message en français, ou chaîne vide
   */
  protected errorOf(name: 'drugId' | 'batchNumber' | 'quantity' | 'unit' | 'receivedDate' | 'expiryDate'): string {
    const c = this.form.controls[name];
    if (!c.touched || c.valid) return '';
    return c.errors?.['min'] ? 'La quantité doit être au moins 1.' : 'Ce champ est obligatoire.';
  }

  /**
   * Capture le fichier déposé ou choisi par l'utilisateur.
   *
   * @param files fichiers acceptés émis par la zone de dépôt
   */
  protected onFilesSelected(files: File[]): void {
    if (files.length) {
      this.selectedFile.set(files[0]);
      this.importResult.set(null);
    }
  }

  /**
   * Signale les fichiers refusés (type, taille ou nombre).
   *
   * @param rejected fichiers refusés avec leur message
   */
  protected onFilesRejected(rejected: GdsFileRejection[]): void {
    this.toast.error(rejected.map(r => r.message).join(' '));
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
        this.toast.error('Échec de l\'import du fichier.');
        this.isImporting.set(false);
      },
    });
  }
}
