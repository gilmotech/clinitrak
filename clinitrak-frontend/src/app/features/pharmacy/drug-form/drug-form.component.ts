import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextModule } from 'primeng/inputtext';
import { LabelPipe } from '../../../core/labels/labels.service';
import { registerPharmacyLabels } from '../../../core/labels/pharmacy.labels';
import { CustomFieldValues } from '../../../core/custom-fields/custom-fields.model';
import {
  DRUG_CATEGORY_OPTIONS,
  DRUG_FORM_OPTIONS,
  InvestigationalDrug,
} from '../../../core/models/pharmacy.model';
import { SystemRole } from '../../../core/models/user.model';
import { PharmacyService } from '../../../core/services/pharmacy.service';
import { hasAnyRole } from '../../../core/store/auth.store';
import { CustomValuesPanelComponent } from '../../../shared/components/custom-values-panel/custom-values-panel.component';
import { DynamicFieldsComponent } from '../../../shared/components/dynamic-fields/dynamic-fields.component';

/**
 * Écran de création (route {@code /pharmacy/drugs/new}) et de consultation/édition des champs personnalisés
 * (route {@code /pharmacy/drugs/:id}) d'un médicament expérimental.
 *
 * <p>À la création, le formulaire reprend exactement les champs du DTO {@code DrugCreateRequest} du pharmacy-service
 * et envoie les champs configurables (objet DRUG) dans {@code customFields}. L'API n'offrant pas de mise à jour des champs
 * natifs d'un médicament, l'écran d'un médicament existant les affiche en lecture seule et ne permet de modifier que
 * ses champs personnalisés via le panneau générique. Création et édition : rôle PHARMACIST (le serveur reste juge).
 */
@Component({
  selector: 'app-drug-form',
  standalone: true,
  imports: [
    LabelPipe, CommonModule, DatePipe, RouterLink, ReactiveFormsModule,
    ButtonModule, CardModule, DropdownModule, InputTextModule,
    DynamicFieldsComponent, CustomValuesPanelComponent,
  ],
  template: `
    <div class="tw-space-y-4">
      <div class="tw-flex tw-items-center tw-justify-between">
        <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900">
          {{ drug() ? drug()!.drugName : 'Nouveau médicament' }}
        </h2>
        <a routerLink="/pharmacy/drugs" class="p-button p-button-secondary tw-inline-flex tw-items-center tw-gap-2">
          <i class="pi pi-arrow-left"></i><span>Médicaments</span>
        </a>
      </div>

      @if (loading()) {
        <div class="tw-flex tw-justify-center tw-py-12">
          <i class="pi pi-spin pi-spinner tw-text-4xl tw-text-blue-500"></i>
        </div>
      } @else if (drug(); as d) {
        <p-card styleClass="tw-border tw-border-gray-100">
          <dl class="tw-grid tw-grid-cols-1 md:tw-grid-cols-2 tw-gap-3 tw-text-sm">
            <div><dt class="tw-text-gray-500">{{ 'pharmacy.drug.study' | t }}</dt><dd class="tw-font-mono">{{ d.studyId }}</dd></div>
            <div><dt class="tw-text-gray-500">{{ 'pharmacy.drug.inn' | t }}</dt><dd>{{ d.inn ?? '—' }}</dd></div>
            <div><dt class="tw-text-gray-500">{{ 'pharmacy.drug.dosage' | t }}</dt><dd>{{ d.dosage ?? '—' }}</dd></div>
            <div><dt class="tw-text-gray-500">{{ 'pharmacy.drug.form' | t }}</dt><dd>{{ d.formLabel }}</dd></div>
            <div><dt class="tw-text-gray-500">{{ 'pharmacy.drug.category' | t }}</dt><dd>{{ d.categoryLabel }}</dd></div>
            <div><dt class="tw-text-gray-500">{{ 'pharmacy.drug.status' | t }}</dt><dd>{{ d.regulatoryStatusLabel }}</dd></div>
            <div><dt class="tw-text-gray-500">{{ 'pharmacy.drug.manufacturer' | t }}</dt><dd>{{ d.manufacturer ?? '—' }}</dd></div>
            <div><dt class="tw-text-gray-500">{{ 'pharmacy.drug.batch' | t }}</dt><dd>{{ d.batchNumber ?? '—' }}</dd></div>
            <div><dt class="tw-text-gray-500">{{ 'pharmacy.drug.expiry' | t }}</dt><dd>{{ d.expiryDate ? (d.expiryDate | date:'dd/MM/yyyy') : '—' }}</dd></div>
            <div><dt class="tw-text-gray-500">{{ 'pharmacy.drug.storage' | t }}</dt><dd>{{ d.storageConditions ?? '—' }}</dd></div>
          </dl>
        </p-card>
        <app-custom-values-panel objectType="DRUG" [objectId]="d.id" [editable]="canWrite()" />
      } @else if (!canWrite()) {
        <p class="tw-text-sm tw-text-red-600" role="alert">Seul le rôle pharmacien peut créer un médicament.</p>
      } @else {
        <p-card styleClass="tw-border tw-border-gray-100">
          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="tw-space-y-4">
            <div class="tw-grid tw-grid-cols-1 md:tw-grid-cols-2 tw-gap-4">
              <div>
                <label for="drug-study" class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'pharmacy.drug.study' | t }} <span class="tw-text-red-500">*</span></label>
                <input id="drug-study" pInputText formControlName="studyId" placeholder="UUID de l'étude" class="tw-w-full" />
              </div>
              <div>
                <label for="drug-name" class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'pharmacy.drug.name' | t }} <span class="tw-text-red-500">*</span></label>
                <input id="drug-name" pInputText formControlName="drugName" class="tw-w-full" />
              </div>
              <div>
                <label for="drug-inn" class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'pharmacy.drug.inn' | t }}</label>
                <input id="drug-inn" pInputText formControlName="inn" class="tw-w-full" />
              </div>
              <div>
                <label for="drug-dosage" class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'pharmacy.drug.dosage' | t }}</label>
                <input id="drug-dosage" pInputText formControlName="dosage" placeholder="Ex : 100 mg" class="tw-w-full" />
              </div>
              <div>
                <label class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'pharmacy.drug.form' | t }} <span class="tw-text-red-500">*</span></label>
                <p-dropdown formControlName="form" [options]="formOptions" optionLabel="label" optionValue="value"
                            placeholder="Sélectionner" class="tw-w-full" />
              </div>
              <div>
                <label class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'pharmacy.drug.category' | t }} <span class="tw-text-red-500">*</span></label>
                <p-dropdown formControlName="category" [options]="categoryOptions" optionLabel="label" optionValue="value"
                            placeholder="Sélectionner" class="tw-w-full" />
              </div>
              <div>
                <label for="drug-manufacturer" class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'pharmacy.drug.manufacturer' | t }}</label>
                <input id="drug-manufacturer" pInputText formControlName="manufacturer" class="tw-w-full" />
              </div>
              <div>
                <label for="drug-batch" class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'pharmacy.drug.batch' | t }}</label>
                <input id="drug-batch" pInputText formControlName="batchNumber" class="tw-w-full" />
              </div>
              <div>
                <label for="drug-expiry" class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'pharmacy.drug.expiry' | t }}</label>
                <input id="drug-expiry" type="date" formControlName="expiryDate" class="tw-w-full tw-border tw-rounded tw-p-2" />
              </div>
              <div>
                <label for="drug-storage" class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'pharmacy.drug.storage' | t }}</label>
                <input id="drug-storage" pInputText formControlName="storageConditions" class="tw-w-full" />
              </div>
              <div>
                <label for="drug-rand" class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'pharmacy.drug.randomizationCode' | t }}</label>
                <input id="drug-rand" pInputText formControlName="randomizationCode" autocomplete="off" class="tw-w-full" />
              </div>
            </div>

            <app-dynamic-fields objectType="DRUG" [(values)]="customFields" (validChange)="customFieldsValid.set($event)" />

            @if (error()) {
              <p class="tw-text-sm tw-text-red-600" role="alert">{{ error() }}</p>
            }
            <div class="tw-flex tw-gap-2">
              <button pButton type="submit" label="Créer le médicament" icon="pi pi-check"
                      [disabled]="form.invalid || !customFieldsValid() || busy()" [loading]="busy()"></button>
            </div>
          </form>
        </p-card>
      }
    </div>
  `,
})
export class DrugFormComponent implements OnInit {
  /** Libellés du module (personnalisables par établissement). */
  protected readonly labels = registerPharmacyLabels();

  private readonly pharmacy = inject(PharmacyService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Création et édition des champs personnalisés : rôle pharmacien (aligné sur le serveur). */
  protected readonly canWrite = hasAnyRole(SystemRole.PHARMACIST);

  /** Options de forme galénique. */
  protected readonly formOptions = DRUG_FORM_OPTIONS;
  /** Options de catégorie réglementaire. */
  protected readonly categoryOptions = DRUG_CATEGORY_OPTIONS;

  /** Médicament existant (mode consultation), sinon null (mode création). */
  protected readonly drug = signal<InvestigationalDrug | null>(null);
  /** Chargement du médicament en cours. */
  protected readonly loading = signal(false);
  /** Envoi en cours. */
  protected readonly busy = signal(false);
  /** Message d'erreur du serveur. */
  protected readonly error = signal<string | null>(null);

  /** Valeurs des champs configurables saisies à la création. */
  protected customFields: CustomFieldValues = {};
  /** Validité des champs configurables. */
  protected readonly customFieldsValid = signal(true);

  /** Formulaire de création (champs de {@code DrugCreateRequest}). */
  protected readonly form = this.fb.group({
    studyId: ['', Validators.required],
    drugName: ['', Validators.required],
    inn: [''],
    dosage: [''],
    form: ['', Validators.required],
    manufacturer: [''],
    batchNumber: [''],
    expiryDate: [''],
    storageConditions: [''],
    category: ['', Validators.required],
    randomizationCode: [''],
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loading.set(true);
      this.pharmacy.getDrug(id).subscribe({
        next: d => { this.drug.set(d); this.loading.set(false); },
        error: e => { this.loading.set(false); this.error.set(e?.error?.detail ?? 'Médicament introuvable'); },
      });
    }
  }

  /** Crée le médicament puis ouvre sa fiche. */
  protected onSubmit(): void {
    if (this.form.invalid || !this.customFieldsValid()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const v = this.form.getRawValue();
    const blank = (s: string) => (s.trim() === '' ? undefined : s.trim());
    this.pharmacy.createDrug({
      studyId: v.studyId,
      drugName: v.drugName,
      inn: blank(v.inn ?? ''),
      dosage: blank(v.dosage ?? ''),
      form: v.form,
      manufacturer: blank(v.manufacturer ?? ''),
      batchNumber: blank(v.batchNumber ?? ''),
      expiryDate: blank(v.expiryDate ?? ''),
      storageConditions: blank(v.storageConditions ?? ''),
      category: v.category,
      randomizationCode: blank(v.randomizationCode ?? ''),
      customFields: this.customFields,
    } as never).subscribe({
      next: created => {
        this.busy.set(false);
        void this.router.navigate(['/pharmacy/drugs', created.id]);
      },
      error: e => {
        this.busy.set(false);
        this.error.set(e?.error?.detail ?? 'Création impossible');
      },
    });
  }
}
