import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber } from '@gilmotech/design-system';
import { GtAlert, GtPageHeader, GtSpinner } from '@gilmotech/design-system/app';
import { CustomFieldValues } from '../../../core/custom-fields/custom-fields.model';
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
 * les champs configurables sont modifiés par le panneau générique. Réservé aux rôles de gestion CTC (le serveur reste juge).
 */
@Component({
  selector: 'app-sponsor-study-form',
  standalone: true,
  imports: [
    RouterLink, ReactiveFormsModule, GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber, GtAlert, GtPageHeader, GtSpinner,
    DynamicFieldsComponent, CustomValuesPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="mx-auto flex max-w-4xl flex-col gap-4">
      <gt-page-header [heading]="study() ? 'Dossier CTC de l’étude' : 'Nouvelle étude promoteur'">
        <a routerLink="/ctc/sponsor-studies" class="no-underline">
          <gds-button variant="secondary">
            <gds-icon gdsIconLeading name="chevron-left" [size]="18" />
            Études promoteur
          </gds-button>
        </a>
      </gt-page-header>

      @if (loading()) {
        <div class="flex justify-center py-12"><gt-spinner [size]="40" label="Chargement du dossier" /></div>
      } @else if (!canWrite()) {
        <gt-alert variant="danger">Accès réservé à la gestion CTC.</gt-alert>
      } @else {
        <gds-card variant="outlined">
          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="flex flex-col gap-4">
            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
              <gds-input label="Étude (identifiant)" required formControlName="studyId" />
              <gds-input label="Chef de projet (identifiant)" formControlName="projectManagerId" />
              <gds-input-number label="Budget total (EUR)" [min]="0" [minFractionDigits]="2" [maxFractionDigits]="2" formControlName="budgetTotal" />
            </div>

            @if (!study()) {
              <app-dynamic-fields objectType="CTC_STUDY" [(values)]="customFields" (validChange)="customFieldsValid.set($event)" />
            }

            @if (error()) { <gt-alert variant="danger">{{ error() }}</gt-alert> }
            @if (saved()) { <p class="m-0 text-sm text-accent-green" role="status">Enregistré</p> }
            <div>
              <gds-button type="submit" [disabled]="form.invalid || !customFieldsValid() || busy()" [loading]="busy()">
                <gds-icon gdsIconLeading name="check" [size]="18" />
                {{ study() ? 'Enregistrer' : 'Créer' }}
              </gds-button>
            </div>
          </form>
        </gds-card>
        @if (study(); as s) {
          <app-custom-values-panel objectType="CTC_STUDY" [objectId]="s.id" [editable]="true" />
        }
      }
    </div>
  `,
})
export class SponsorStudyFormComponent implements OnInit {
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
