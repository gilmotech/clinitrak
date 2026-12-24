import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  GdsButton, GdsCard, GdsIcon, GdsInput, GdsSelect, GdsTextarea, GdsToastService,
} from '@gilmotech/design-system';
import { GtPageHeader, GtSpinner, GtTooltip } from '@gilmotech/design-system/app';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { EthicsService } from '../../../core/services/ethics.service';
import {
  REVIEW_DECISION_OPTIONS,
  REVIEW_TYPE_OPTIONS,
  DecisionUpdateRequest,
  EthicsReviewCreateRequest,
  EthicsReviewResponse,
} from '../../../core/models/ethics.model';

/**
 * Composant formulaire de création / mise à jour d'un avis CE.
 *
 * <p>Fonctionne en deux modes :
 * - Mode <strong>CRÉATION</strong> (route {@code /ethics/reviews/new}) : formulaire en 2 étapes
 *   via un indicateur d'étapes Tailwind (pas de stepper dans le design system) pour saisir l'étude, le type et les détails.
 * - Mode <strong>DÉCISION</strong> (route {@code /ethics/reviews/:id/decision}) : formulaire
 *   simplifié pour enregistrer la décision du comité sur un avis existant.
 *
 * <p>La détection du mode est faite via un {@link computed} basé sur l'URL courante.
 * La soumission appelle respectivement {@link EthicsService#createReview} ou
 * {@link EthicsService#updateDecision}.
 */
@Component({
  selector: 'app-ethics-review-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    GdsButton,
    GdsCard,
    GdsDatePicker,
    GdsIcon,
    GdsInput,
    GdsSelect,
    GdsTextarea,
    GtPageHeader,
    GtSpinner,
    GtTooltip,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="max-w-3xl mx-auto flex flex-col gap-6">

      <!-- En-tête -->
      <div class="flex items-center gap-3">
        <gds-button
          variant="ghost"
          iconOnly
          ariaLabel="Retour à la liste"
          gtTooltip="Retour à la liste"
          (click)="router.navigate(['/ethics/reviews'])"
        >
          <gds-icon name="chevron-left" [size]="20" />
        </gds-button>
        <div class="flex-1">
          @if (isDecisionMode()) {
            <gt-page-header
              [heading]="'Décision CE — ' + (existingReview()?.ethicsNumber ?? '')"
              subtitle="Enregistrez la décision du comité d'éthique"
            />
          } @else {
            <gt-page-header
              heading="Nouvel avis CE"
              subtitle="Soumettez une nouvelle demande au comité d'éthique"
            />
          }
        </div>
      </div>

      <!-- ───── MODE DÉCISION ───── -->
      @if (isDecisionMode()) {
        <gds-card variant="outlined" padding="p-0">
          <div class="px-6 py-4 border-b border-border">
            <h2 class="text-lg font-semibold text-ink">Enregistrement de la décision</h2>
          </div>

          @if (isLoadingReview()) {
            <div class="flex justify-center py-10">
              <gt-spinner />
            </div>
          }

          @if (!isLoadingReview() && decisionForm) {
            <form [formGroup]="decisionForm" (ngSubmit)="onDecisionSubmit()" class="p-6 flex flex-col gap-5">

              <gds-select
                label="Décision"
                required
                formControlName="decision"
                [options]="decisionOptions"
                optionLabel="label"
                optionValue="value"
                placeholder="Sélectionner la décision"
                [error]="decisionForm.get('decision')?.invalid && decisionForm.get('decision')?.touched ? 'Ce champ est obligatoire.' : ''"
              />

              <gds-date-picker
                label="Date de décision"
                [required]="true"
                formControlName="decisionDate"
                locale="fr-BE"
                placeholder="JJ/MM/AAAA"
                [error]="decisionForm.get('decisionDate')?.invalid && decisionForm.get('decisionDate')?.touched ? 'Ce champ est obligatoire.' : ''"
              />

              <gds-date-picker label="Date de revue du comité" formControlName="reviewDate" locale="fr-BE" placeholder="JJ/MM/AAAA" />

              <gds-date-picker label="Prochaine revue requise" formControlName="nextReviewDate" locale="fr-BE" placeholder="JJ/MM/AAAA" />

              <gds-textarea
                label="Commentaires / conditions"
                formControlName="comments"
                [rows]="4"
                placeholder="Motivations, conditions d'approbation, informations complémentaires requises..."
              />

              <div class="flex justify-end gap-2 pt-2">
                <gds-button variant="ghost" (click)="router.navigate(['/ethics/reviews'])">Annuler</gds-button>
                <gds-button [loading]="isSubmitting()" [disabled]="decisionForm.invalid || isSubmitting()" (click)="onDecisionSubmit()">
                  <gds-icon gdsIconLeading name="check" [size]="18" />
                  Enregistrer la décision
                </gds-button>
              </div>

            </form>
          }
        </gds-card>
      }

      <!-- ───── MODE CRÉATION (2 étapes) ───── -->
      @if (!isDecisionMode()) {

        <!-- Indicateur d'étapes -->
        <ol class="flex items-center gap-3 list-none p-0 m-0" aria-label="Étapes du formulaire">
          @for (label of stepLabels; track label; let i = $index) {
            <li class="flex items-center gap-3" [attr.aria-current]="activeStep() === i ? 'step' : null">
              <span
                class="w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold shrink-0"
                [class]="activeStep() >= i ? 'bg-brand-600 text-white' : 'bg-muted text-ink-soft border border-border'"
              >
                @if (activeStep() > i) {
                  <gds-icon name="check" [size]="16" />
                } @else {
                  {{ i + 1 }}
                }
              </span>
              <span class="text-sm" [class]="activeStep() === i ? 'font-semibold text-ink' : 'text-ink-soft'">{{ label }}</span>
              @if (i < stepLabels.length - 1) {
                <span class="w-10 border-t border-border" aria-hidden="true"></span>
              }
            </li>
          }
        </ol>

        <form [formGroup]="createForm" (ngSubmit)="onCreateSubmit()">

          <!-- Étape 1 : Identification de l'étude -->
          <gds-card variant="outlined" padding="p-6" [class.hidden]="activeStep() !== 0">
            <div class="flex flex-col gap-5">
              <gds-input
                label="Identifiant de l'étude (UUID)"
                required
                formControlName="studyId"
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                hint="Entrez l'UUID de l'étude clinique telle qu'elle apparaît dans le Study Service."
                [error]="createForm.get('studyId')?.invalid && createForm.get('studyId')?.touched ? 'L’identifiant de l’étude est obligatoire.' : ''"
              />

              <gds-select
                label="Type d'avis"
                required
                formControlName="reviewType"
                [options]="reviewTypeOptions"
                optionLabel="label"
                optionValue="value"
                placeholder="Sélectionner le type"
                [error]="createForm.get('reviewType')?.invalid && createForm.get('reviewType')?.touched ? 'Ce champ est obligatoire.' : ''"
              />

              <gds-input label="Rapporteur" formControlName="rapporteurName" placeholder="Nom du rapporteur désigné" />

              <div class="flex justify-end pt-2">
                <gds-button
                  [disabled]="!!createForm.get('studyId')?.invalid || !!createForm.get('reviewType')?.invalid"
                  (click)="goToStep(1)"
                >
                  Suivant
                  <gds-icon gdsIconTrailing name="arrow-right" [size]="18" />
                </gds-button>
              </div>
            </div>
          </gds-card>

          <!-- Étape 2 : Détails et commentaires -->
          <gds-card variant="outlined" padding="p-6" [class.hidden]="activeStep() !== 1">
            <div class="flex flex-col gap-5">
              <gds-date-picker
                label="Date de soumission"
                [required]="true"
                formControlName="submissionDate"
                [max]="today"
                locale="fr-BE"
                placeholder="JJ/MM/AAAA"
                [error]="createForm.get('submissionDate')?.invalid && createForm.get('submissionDate')?.touched ? 'Ce champ est obligatoire.' : ''"
              />

              <gds-textarea
                label="Commentaires"
                formControlName="comments"
                [rows]="4"
                placeholder="Informations complémentaires sur la soumission..."
              />

              <!-- Récapitulatif -->
              <div class="bg-brand-50 border border-border rounded-card p-4 flex flex-col gap-2">
                <p class="text-sm font-semibold text-brand-700">Récapitulatif</p>
                <dl class="grid grid-cols-2 gap-2 text-sm m-0">
                  <dt class="text-ink-soft">ID Étude :</dt>
                  <dd class="font-mono text-ink text-xs m-0">{{ createForm.get('studyId')?.value || '—' }}</dd>
                  <dt class="text-ink-soft">Type :</dt>
                  <dd class="font-semibold text-ink m-0">{{ getReviewTypeLabel(createForm.get('reviewType')?.value) }}</dd>
                  <dt class="text-ink-soft">Rapporteur :</dt>
                  <dd class="text-ink m-0">{{ createForm.get('rapporteurName')?.value || '—' }}</dd>
                </dl>
              </div>

              <div class="flex justify-between pt-2">
                <gds-button variant="secondary" (click)="goToStep(0)">
                  <gds-icon gdsIconLeading name="chevron-left" [size]="18" />
                  Précédent
                </gds-button>
                <gds-button [loading]="isSubmitting()" [disabled]="createForm.invalid || isSubmitting()" (click)="onCreateSubmit()">
                  <gds-icon gdsIconLeading name="check" [size]="18" />
                  Soumettre l'avis
                </gds-button>
              </div>
            </div>
          </gds-card>

        </form>
      }

    </div>
  `,
})
export class EthicsReviewFormComponent implements OnInit {

  protected readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly ethicsService = inject(EthicsService);
  private readonly fb = inject(FormBuilder);
  private readonly toasts = inject(GdsToastService);

  /** Libellés des étapes du formulaire de création. */
  protected readonly stepLabels = ["Identification de l'étude", 'Détails et commentaires'];

  /** Options des sélecteurs. */
  protected readonly reviewTypeOptions = REVIEW_TYPE_OPTIONS;
  protected readonly decisionOptions = REVIEW_DECISION_OPTIONS;

  /** Date du jour pour limiter le calendrier de soumission. */
  protected readonly today = new Date();

  // ─── État réactif ──────────────────────────────────────────
  /** Vrai si la route contient /decision (mode mise à jour de décision). */
  protected readonly isDecisionMode = computed(() =>
    this.route.snapshot.url.map(s => s.path).join('/').includes('decision'),
  );

  /** Étape active (0 ou 1). */
  protected readonly activeStep = signal(0);
  /** Indicateur de soumission en cours. */
  protected readonly isSubmitting = signal(false);
  /** Indicateur de chargement de l'avis existant. */
  protected readonly isLoadingReview = signal(false);
  /** Avis existant chargé en mode décision. */
  protected readonly existingReview = signal<EthicsReviewResponse | null>(null);

  /** Formulaire réactif pour le mode création. */
  protected createForm!: FormGroup;
  /** Formulaire réactif pour le mode décision. */
  protected decisionForm!: FormGroup;

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    if (this.isDecisionMode()) {
      this.initDecisionForm();
      const id = this.route.snapshot.paramMap.get('id');
      if (id) {
        this.loadExistingReview(id);
      }
    } else {
      this.initCreateForm();
    }
  }

  /** Initialise le formulaire de création en 2 étapes. */
  private initCreateForm(): void {
    this.createForm = this.fb.group({
      studyId:        ['', Validators.required],
      reviewType:     [null, Validators.required],
      rapporteurName: [''],
      submissionDate: [null, Validators.required],
      comments:       [''],
    });
  }

  /** Initialise le formulaire de mise à jour de décision. */
  private initDecisionForm(): void {
    this.decisionForm = this.fb.group({
      decision:      [null, Validators.required],
      decisionDate:  [null, Validators.required],
      reviewDate:    [null],
      nextReviewDate:[null],
      comments:      [''],
    });
  }

  /**
   * Charge un avis CE existant pour préremplir les métadonnées affichées.
   *
   * @param id identifiant UUID de l'avis CE
   */
  private loadExistingReview(id: string): void {
    this.isLoadingReview.set(true);
    this.ethicsService.getReview(id).subscribe({
      next: (review) => {
        this.existingReview.set(review);
        this.isLoadingReview.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement avis CE', err);
        this.isLoadingReview.set(false);
      },
    });
  }

  /**
   * Navigue vers l'étape indiquée.
   *
   * @param step numéro de l'étape cible (0 ou 1)
   */
  protected goToStep(step: number): void {
    this.activeStep.set(step);
  }

  /**
   * Soumet le formulaire de création d'un nouvel avis CE.
   * Navigue vers {@code /ethics/reviews} en cas de succès.
   */
  protected onCreateSubmit(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }

    const raw = this.createForm.value;
    const request: EthicsReviewCreateRequest = {
      studyId:        raw.studyId,
      reviewType:     raw.reviewType,
      submissionDate: this.formatDate(raw.submissionDate),
      rapporteurName: raw.rapporteurName || undefined,
      comments:       raw.comments || undefined,
    };

    this.isSubmitting.set(true);
    this.ethicsService.createReview(request).subscribe({
      next: () => {
        this.toasts.success('Avis CE soumis avec succès.');
        this.isSubmitting.set(false);
        setTimeout(() => this.router.navigate(['/ethics/reviews']), 1500);
      },
      error: (err) => {
        console.error('Erreur création avis CE', err);
        this.toasts.error('Impossible de soumettre l\'avis CE.');
        this.isSubmitting.set(false);
      },
    });
  }

  /**
   * Soumet la mise à jour de la décision CE sur l'avis existant.
   * Navigue vers {@code /ethics/reviews} en cas de succès.
   */
  protected onDecisionSubmit(): void {
    if (this.decisionForm.invalid) {
      this.decisionForm.markAllAsTouched();
      return;
    }

    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;

    const raw = this.decisionForm.value;
    const request: DecisionUpdateRequest = {
      decision:      raw.decision,
      decisionDate:  this.formatDate(raw.decisionDate),
      reviewDate:    raw.reviewDate     ? this.formatDate(raw.reviewDate)     : undefined,
      nextReviewDate:raw.nextReviewDate  ? this.formatDate(raw.nextReviewDate) : undefined,
      comments:      raw.comments || undefined,
    };

    this.isSubmitting.set(true);
    this.ethicsService.updateDecision(id, request).subscribe({
      next: () => {
        this.toasts.success('Décision enregistrée.');
        this.isSubmitting.set(false);
        setTimeout(() => this.router.navigate(['/ethics/reviews']), 1500);
      },
      error: (err) => {
        console.error('Erreur mise à jour décision', err);
        this.toasts.error('Impossible d\'enregistrer la décision.');
        this.isSubmitting.set(false);
      },
    });
  }

  /**
   * Retourne le libellé d'un type d'avis CE depuis sa valeur enum.
   *
   * @param value valeur de l'enum ReviewType
   * @returns libellé affiché
   */
  protected getReviewTypeLabel(value: string | null): string {
    if (!value) return '—';
    return REVIEW_TYPE_OPTIONS.find(o => o.value === value)?.label ?? value;
  }

  /**
   * Formate un objet Date (issu de gds-date-picker) en chaîne ISO 8601 (yyyy-MM-dd).
   *
   * @param date valeur issue du sélecteur de date
   * @returns chaîne ISO 8601
   */
  private formatDate(date: Date | string): string {
    if (typeof date === 'string') return date;
    const d = date as Date;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
