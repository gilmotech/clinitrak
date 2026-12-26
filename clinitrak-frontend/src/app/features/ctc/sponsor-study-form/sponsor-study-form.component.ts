import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { CustomFieldValues } from '../../../core/custom-fields/custom-fields.model';
import { LabelPipe } from '../../../core/labels/labels.service';
import { registerCtcLabels } from '../../../core/labels/ctc.labels';
import { SponsorStudy } from '../../../core/models/ctc.model';
import { SystemRole } from '../../../core/models/user.model';
import { CtcService } from '../../../core/services/ctc.service';
import { hasAnyRole } from '../../../core/store/auth.store';
import { CustomValuesPanelComponent } from '../../../shared/components/custom-values-panel/custom-values-panel.component';
import { DynamicFieldsComponent } from '../../../shared/components/dynamic-fields/dynamic-fields.component';

/**
 * Création ({@code /ctc/sponsor-studies/new}) et édition ({@code /ctc/sponsor-studies/:id}) d'un dossier CTC d'étude promoteur.
 *
 * <p>Création : champs du DTO {@code SponsorStudyCreateRequest} (étude, chef de projet, budget) et champs configurables
 * (objet CTC_STUDY) dans {@code customFields}. Édition : chef de projet et budget par {@code PUT /sponsor-studies/{id}} ;
 * les champs configurables sont modifiés par le panneau générique. Réservé au rôle CTC_MANAGER (le serveur reste juge).
 */
@Component({
  selector: 'app-sponsor-study-form',
  standalone: true,
  imports: [
    LabelPipe, CommonModule, RouterLink, ReactiveFormsModule, ButtonModule, CardModule, InputTextModule,
    DynamicFieldsComponent, CustomValuesPanelComponent,
  ],
  template: `
    <div class="tw-space-y-4">
      <div class="tw-flex tw-items-center tw-justify-between">
        <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900">
          {{ study() ? 'Dossier CTC de l’étude' : 'Nouvelle étude promoteur' }}
        </h2>
        <a routerLink="/ctc/sponsor-studies" class="p-button p-button-secondary tw-inline-flex tw-items-center tw-gap-2">
          <i class="pi pi-arrow-left"></i><span>Études promoteur</span>
        </a>
      </div>

      @if (loading()) {
        <div class="tw-flex tw-justify-center tw-py-12">
          <i class="pi pi-spin pi-spinner tw-text-4xl tw-text-blue-500"></i>
        </div>
      } @else if (!canWrite()) {
        <p class="tw-text-sm tw-text-red-600" role="alert">Accès réservé à la gestion CTC.</p>
      } @else {
        <p-card styleClass="tw-border tw-border-gray-100">
          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="tw-space-y-4">
            <div class="tw-grid tw-grid-cols-1 md:tw-grid-cols-2 tw-gap-4">
              <div>
                <label for="ss-study" class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'ctc.sponsorStudy.study' | t }} <span class="tw-text-red-500">*</span></label>
                <input id="ss-study" pInputText formControlName="studyId" class="tw-w-full" />
              </div>
              <div>
                <label for="ss-pm" class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'ctc.sponsorStudy.projectManager' | t }}</label>
                <input id="ss-pm" pInputText formControlName="projectManagerId" class="tw-w-full" />
              </div>
              <div>
                <label for="ss-budget" class="tw-block tw-text-sm tw-font-medium tw-mb-1">{{ 'ctc.sponsorStudy.budgetTotal' | t }}</label>
                <input id="ss-budget" type="number" min="0" step="0.01" formControlName="budgetTotal" class="tw-w-full tw-border tw-rounded tw-p-2" />
              </div>
            </div>

            @if (!study()) {
              <app-dynamic-fields objectType="CTC_STUDY" [(values)]="customFields" (validChange)="customFieldsValid.set($event)" />
            }

            @if (error()) {
              <p class="tw-text-sm tw-text-red-600" role="alert">{{ error() }}</p>
            }
            @if (saved()) {
              <p class="tw-text-sm tw-text-green-700" role="status">Enregistré</p>
            }
            <button pButton type="submit" [label]="study() ? 'Enregistrer' : 'Créer'" icon="pi pi-check"
                    [disabled]="form.invalid || !customFieldsValid() || busy()" [loading]="busy()"></button>
          </form>
        </p-card>
        @if (study(); as s) {
          <app-custom-values-panel objectType="CTC_STUDY" [objectId]="s.id" [editable]="true" />
        }
      }
    </div>
  `,
})
export class SponsorStudyFormComponent implements OnInit {
  /** Libellés du module (personnalisables par établissement). */
  protected readonly labels = registerCtcLabels();

  private readonly ctc = inject(CtcService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Écriture : gestion CTC (aligné sur le serveur). */
  protected readonly canWrite = hasAnyRole(SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR);

  /** Étude promoteur en édition, null en création. */
  protected readonly study = signal<SponsorStudy | null>(null);
  /** Chargement en cours. */
  protected readonly loading = signal(false);
  /** Envoi en cours. */
  protected readonly busy = signal(false);
  /** Enregistrement réussi (édition). */
  protected readonly saved = signal(false);
  /** Message d'erreur du serveur. */
  protected readonly error = signal<string | null>(null);

  /** Valeurs des champs configurables saisies à la création. */
  protected customFields: CustomFieldValues = {};
  /** Validité des champs configurables. */
  protected readonly customFieldsValid = signal(true);

  /** Formulaire (champs de {@code SponsorStudyCreateRequest}). */
  protected readonly form = this.fb.group({
    studyId: ['', Validators.required],
    projectManagerId: [''],
    budgetTotal: [null as number | null],
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      return;
    }
    this.loading.set(true);
    // Pas d'endpoint de lecture unitaire : on retrouve le dossier dans la liste du tenant.
    this.ctc.getSponsorStudies().subscribe({
      next: list => {
        const found = list.find(s => s.id === id) ?? null;
        this.study.set(found);
        if (found) {
          this.form.patchValue({ studyId: found.studyId, projectManagerId: found.projectManagerId ?? '', budgetTotal: found.budgetTotal ?? null });
          this.form.controls.studyId.disable();
        } else {
          this.error.set('Dossier introuvable');
        }
        this.loading.set(false);
      },
      error: e => { this.loading.set(false); this.error.set(e?.error?.detail ?? 'Chargement impossible'); },
    });
  }

  /** Crée le dossier (puis ouvre son édition) ou met à jour chef de projet et budget. */
  protected onSubmit(): void {
    if (this.form.invalid || !this.customFieldsValid()) {
      return;
    }
    this.busy.set(true);
    this.saved.set(false);
    this.error.set(null);
    const v = this.form.getRawValue();
    const pm = (v.projectManagerId ?? '').trim();
    const current = this.study();
    const request$ = current
      ? this.ctc.updateSponsorStudy(current.id, { projectManagerId: pm || null, budgetTotal: v.budgetTotal })
      : this.ctc.createSponsorStudy({
          studyId: v.studyId, projectManagerId: pm || undefined, budgetTotal: v.budgetTotal ?? undefined,
          customFields: this.customFields,
        } as Partial<SponsorStudy>);
    request$.subscribe({
      next: result => {
        this.busy.set(false);
        if (current) {
          this.study.set({ ...current, ...result });
          this.saved.set(true);
        } else {
          void this.router.navigate(['/ctc/sponsor-studies', result.id]);
        }
      },
      error: e => { this.busy.set(false); this.error.set(e?.error?.detail ?? 'Enregistrement impossible'); },
    });
  }
}
