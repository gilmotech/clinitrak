import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { GdsButton, GdsCard, GdsIcon, GdsInput, GdsSelect } from '@gilmotech/design-system';
import { GtAlert, GtPageHeader, GtSpinner } from '@gilmotech/design-system/app';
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
    DatePipe, RouterLink, ReactiveFormsModule, GdsButton, GdsCard, GdsIcon, GdsInput, GdsSelect, GtAlert, GtPageHeader, GtSpinner,
    DynamicFieldsComponent, CustomValuesPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="mx-auto flex max-w-4xl flex-col gap-4">
      <gt-page-header [heading]="drug() ? drug()!.drugName : 'Nouveau médicament'">
        <a routerLink="/pharmacy/drugs" class="no-underline">
          <gds-button variant="secondary">
            <gds-icon gdsIconLeading name="chevron-left" [size]="18" />
            Médicaments
          </gds-button>
        </a>
      </gt-page-header>

      @if (loading()) {
        <div class="flex justify-center py-12"><gt-spinner [size]="40" label="Chargement du médicament" /></div>
      } @else if (drug(); as d) {
        <gds-card variant="outlined">
          <dl class="m-0 grid grid-cols-1 gap-3 text-sm md:grid-cols-2">
            <div><dt class="text-ink-faint">Étude (identifiant)</dt><dd class="m-0 font-mono text-ink">{{ d.studyId }}</dd></div>
            <div><dt class="text-ink-faint">DCI (INN)</dt><dd class="m-0 text-ink">{{ d.inn ?? '—' }}</dd></div>
            <div><dt class="text-ink-faint">Dosage</dt><dd class="m-0 text-ink">{{ d.dosage ?? '—' }}</dd></div>
            <div><dt class="text-ink-faint">Forme galénique</dt><dd class="m-0 text-ink">{{ d.formLabel }}</dd></div>
            <div><dt class="text-ink-faint">Catégorie</dt><dd class="m-0 text-ink">{{ d.categoryLabel }}</dd></div>
            <div><dt class="text-ink-faint">Statut réglementaire</dt><dd class="m-0 text-ink">{{ d.regulatoryStatusLabel }}</dd></div>
            <div><dt class="text-ink-faint">Fabricant</dt><dd class="m-0 text-ink">{{ d.manufacturer ?? '—' }}</dd></div>
            <div><dt class="text-ink-faint">N° de lot</dt><dd class="m-0 text-ink">{{ d.batchNumber ?? '—' }}</dd></div>
            <div><dt class="text-ink-faint">Péremption</dt><dd class="m-0 text-ink">{{ d.expiryDate ? (d.expiryDate | date:'dd/MM/yyyy') : '—' }}</dd></div>
            <div><dt class="text-ink-faint">Conditions de stockage</dt><dd class="m-0 text-ink">{{ d.storageConditions ?? '—' }}</dd></div>
          </dl>
        </gds-card>
        <app-custom-values-panel objectType="DRUG" [objectId]="d.id" [editable]="canWrite()" />
      } @else if (error() && !canWrite()) {
        <gt-alert variant="danger">{{ error() }}</gt-alert>
      } @else if (!canWrite()) {
        <gt-alert variant="danger">Seul le rôle pharmacien peut créer un médicament.</gt-alert>
      } @else {
        <gds-card variant="outlined">
          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="flex flex-col gap-4">
            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
              <gds-input label="Étude (identifiant)" required formControlName="studyId" placeholder="UUID de l'étude" />
              <gds-input label="Nom du médicament" required formControlName="drugName" />
              <gds-input label="DCI (INN)" formControlName="inn" />
              <gds-input label="Dosage" formControlName="dosage" placeholder="Ex : 100 mg" />
              <gds-select label="Forme galénique" required formControlName="form" [options]="formOptions" optionLabel="label" optionValue="value" placeholder="Sélectionner" />
              <gds-select label="Catégorie" required formControlName="category" [options]="categoryOptions" optionLabel="label" optionValue="value" placeholder="Sélectionner" />
              <gds-input label="Fabricant" formControlName="manufacturer" />
              <gds-input label="N° de lot" formControlName="batchNumber" />
              <gds-input label="Péremption" type="date" formControlName="expiryDate" />
              <gds-input label="Conditions de stockage" formControlName="storageConditions" />
              <gds-input label="Code de randomisation" formControlName="randomizationCode" autocomplete="off" />
            </div>

            <app-dynamic-fields objectType="DRUG" [(values)]="customFields" (validChange)="customFieldsValid.set($event)" />

            @if (error()) { <gt-alert variant="danger">{{ error() }}</gt-alert> }
            <div>
              <gds-button type="submit" [disabled]="form.invalid || !customFieldsValid() || busy()" [loading]="busy()">
                <gds-icon gdsIconLeading name="check" [size]="18" />
                Créer le médicament
              </gds-button>
            </div>
          </form>
        </gds-card>
      }
    </div>
  `,
})
export class DrugFormComponent implements OnInit {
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
