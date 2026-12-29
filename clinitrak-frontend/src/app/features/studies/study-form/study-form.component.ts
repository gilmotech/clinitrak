import { Component, inject, OnInit, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsInputNumber, GdsSelect, GdsTextarea, GdsToastService,
} from '@gilmotech/design-system';
import { GtPageHeader, GtSpinner } from '@gilmotech/design-system/app';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { DynamicFieldsComponent } from '../../../shared/components/dynamic-fields/dynamic-fields.component';
import { StudyService } from '../../../core/services/study.service';
import { ExchangeRequestsService } from '../../../core/services/exchange-requests.service';
import { exchangeReference } from '../../exchange-requests/exchange-request-list/exchange-request-list.component';
import {
  STUDY_TYPE_OPTIONS,
  SPONSOR_TYPE_OPTIONS,
  STUDY_PHASE_OPTIONS,
  StudyCreateRequest,
  StudyType,
  SponsorType,
  StudyPhase,
  StudyResponse,
} from '../../../core/models/study.model';

/**
 * Composant formulaire de création et modification d'une étude clinique.
 *
 * <p>Formulaire en 3 étapes (indicateur d'étapes Tailwind, sans équivalent dans le design system) :
 * <ol>
 *   <li>Identification — numéros réglementaires, type, sponsor</li>
 *   <li>Détails scientifiques — investigateur, phase, dates, enrollment</li>
 *   <li>Confirmation — récapitulatif en lecture seule avant envoi</li>
 * </ol>
 *
 * <p>Le mode CREATE vs EDIT est détecté automatiquement depuis le paramètre {@code :id}
 * dans la route. En mode EDIT, les données existantes sont préchargées.
 *
 * <p>La validation réactive (Angular Reactive Forms) garantit que {@code title},
 * {@code studyType} et {@code sponsorType} sont obligatoires.
 */
@Component({
  selector: 'app-study-form',
  standalone: true,
  imports: [
    DynamicFieldsComponent,
    ReactiveFormsModule,
    GdsButton,
    GdsCard,
    GdsCheckbox,
    GdsDatePicker,
    GdsIcon,
    GdsInput,
    GdsInputNumber,
    GdsSelect,
    GdsTextarea,
    GtPageHeader,
    GtSpinner,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="mx-auto flex max-w-4xl flex-col gap-6">

      <gt-page-header
        [heading]="isEditMode() ? 'Modifier l’étude' : 'Nouvelle étude clinique'"
        [subtitle]="subtitle()"
      >
        <gds-button variant="secondary" (click)="goBack()">
          <gds-icon gdsIconLeading name="chevron-left" [size]="18" />
          Retour
        </gds-button>
      </gt-page-header>

      @if (fromRequestId() && !isEditMode()) {
        <p class="m-0 rounded-card bg-accent-blue-soft p-3 text-sm text-ink" role="status" data-testid="from-request">
          Étude créée à partir de la demande d'échange {{ fromRequestRef() }} : titre et description sont préremplis ;
          la demande sera liée à l'étude à la création.
        </p>
      }

      @if (isLoadingStudy()) {
        <div class="flex justify-center py-16">
          <gt-spinner />
        </div>
      } @else {

        <!-- Indicateur d'étapes -->
        <ol class="m-0 flex list-none gap-2 p-0" aria-label="Étapes du formulaire">
          @for (step of steps; track step; let i = $index) {
            <li
              class="flex flex-1 items-center gap-2 rounded-control border px-3 py-2 text-sm"
              [class]="i === activeStepIndex ? 'border-brand-600 bg-brand-50 text-brand-700 font-semibold' : 'border-border bg-surface text-ink-soft'"
              [attr.aria-current]="i === activeStepIndex ? 'step' : null"
            >
              <span
                class="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                [class]="i === activeStepIndex ? 'bg-brand-600 text-white' : 'bg-muted text-ink-soft'"
              >{{ i + 1 }}</span>
              <span>{{ step }}</span>
            </li>
          }
        </ol>

        <!-- ─── Étape 1 : Identification ─── -->
        @if (activeStepIndex === 0) {
          <div class="flex flex-col gap-6">
            <gds-card variant="outlined" padding="p-5">
              <h2 class="mb-4 text-lg font-semibold text-ink">Informations générales</h2>
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <gds-input
                  class="sm:col-span-2"
                  label="Titre complet"
                  required
                  placeholder="Titre officiel de l'étude…"
                  [formControl]="f['title']"
                  [error]="f['title'].invalid && f['title'].dirty ? 'Le titre est obligatoire (3 caractères minimum).' : ''"
                />
                <gds-input label="Acronyme" placeholder="Ex : TRIAL-2025" [formControl]="f['acronym']" />
                <gds-select
                  label="Type d'étude *"
                  [options]="studyTypeOptions"
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Sélectionner…"
                  [formControl]="f['studyType']"
                  [error]="f['studyType'].invalid && f['studyType'].dirty ? 'Le type d’étude est obligatoire.' : ''"
                />
                <gds-select
                  label="Type de sponsor *"
                  [options]="sponsorTypeOptions"
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Sélectionner…"
                  [formControl]="f['sponsorType']"
                  [error]="f['sponsorType'].invalid && f['sponsorType'].dirty ? 'Le type de sponsor est obligatoire.' : ''"
                />
                <div class="flex items-end pb-2">
                  <gds-checkbox
                    label="Sponsor = CUSL (Cliniques universitaires Saint-Luc)"
                    [formControl]="f['isSponsorCusl']"
                  />
                </div>
              </div>
            </gds-card>

            <gds-card variant="outlined" padding="p-5">
              <h2 class="mb-4 text-lg font-semibold text-ink">Numéros réglementaires</h2>
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <gds-input label="N° éthique" placeholder="Comité d'éthique…" [formControl]="f['ethicsNumber']" />
                <gds-input label="N° EudraCT" placeholder="EudraCT…" [formControl]="f['eudractNumber']" />
                <gds-input label="N° CTIS" placeholder="CTIS…" [formControl]="f['ctisNumber']" />
              </div>
            </gds-card>

            <div class="flex justify-end">
              <gds-button [disabled]="isStep1Invalid()" (click)="nextStep()">
                Suivant
                <gds-icon gdsIconTrailing name="arrow-right" [size]="18" />
              </gds-button>
            </div>
          </div>
        }

        <!-- ─── Étape 2 : Détails scientifiques ─── -->
        @if (activeStepIndex === 1) {
          <div class="flex flex-col gap-6">
            <gds-card variant="outlined" padding="p-5">
              <h2 class="mb-4 text-lg font-semibold text-ink">Équipe et science</h2>
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <gds-input label="Sponsor" placeholder="Nom du sponsor…" [formControl]="f['sponsor']" />
                <gds-input label="Investigateur principal" placeholder="Dr …" [formControl]="f['principalInvestigator']" />
                <gds-input label="Aire thérapeutique" placeholder="Oncologie, cardiologie…" [formControl]="f['therapeuticArea']" />
                <gds-select
                  label="Phase"
                  [options]="studyPhaseOptions"
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Sélectionner une phase"
                  [formControl]="f['phase']"
                />
              </div>
            </gds-card>

            <gds-card variant="outlined" padding="p-5">
              <h2 class="mb-4 text-lg font-semibold text-ink">Dates et inclusions</h2>
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <gds-date-picker label="Date de début" locale="fr-BE" placeholder="jj/mm/aaaa" [formControl]="f['startDate']" />
                <gds-date-picker label="Date de fin prévue" locale="fr-BE" placeholder="jj/mm/aaaa" [formControl]="f['endDate']" />
                <gds-input-number
                  label="Objectif d'inclusion"
                  [min]="0"
                  placeholder="Nombre de patients"
                  [formControl]="f['targetEnrollment']"
                />
              </div>
            </gds-card>

            <gds-card variant="outlined" padding="p-5">
              <h2 class="mb-4 text-lg font-semibold text-ink">Description</h2>
              <gds-textarea
                ariaLabel="Description de l'étude"
                [rows]="4"
                placeholder="Description de l'étude, objectifs, critères d'inclusion…"
                [formControl]="f['description']"
              />
            </gds-card>

            <gds-card variant="outlined" padding="p-5" data-testid="custom-fields">
              <app-dynamic-fields objectType="STUDY" [(values)]="customFields" (validChange)="customFieldsValid.set($event)" />
            </gds-card>

            <div class="flex justify-between">
              <gds-button variant="secondary" (click)="prevStep()">
                <gds-icon gdsIconLeading name="chevron-left" [size]="18" />
                Précédent
              </gds-button>
              <gds-button (click)="nextStep()">
                Suivant
                <gds-icon gdsIconTrailing name="arrow-right" [size]="18" />
              </gds-button>
            </div>
          </div>
        }

        <!-- ─── Étape 3 : Confirmation ─── -->
        @if (activeStepIndex === 2) {
          <div class="flex flex-col gap-6">

            <div class="flex gap-3 rounded-card border border-border bg-accent-blue-soft p-4">
              <gds-icon name="info" [size]="18" class="mt-0.5 shrink-0 text-accent-blue" />
              <p class="m-0 text-sm text-ink">
                Vérifiez les informations avant de
                {{ isEditMode() ? 'enregistrer les modifications' : 'créer l’étude' }}.
              </p>
            </div>

            <!-- Récapitulatif -->
            <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">

              <gds-card variant="outlined" padding="p-5">
                <h2 class="mb-4 text-lg font-semibold text-ink">Identification</h2>
                <dl class="m-0 flex flex-col gap-3">
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">Titre</dt>
                    <dd class="m-0 mt-0.5 text-sm font-medium text-ink">{{ studyForm.get('title')?.value || '—' }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">Acronyme</dt>
                    <dd class="m-0 mt-0.5 text-sm text-ink">{{ studyForm.get('acronym')?.value || '—' }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">Type d'étude</dt>
                    <dd class="m-0 mt-0.5 text-sm text-ink">{{ studyTypeLabel() }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">Type de sponsor</dt>
                    <dd class="m-0 mt-0.5 text-sm text-ink">{{ sponsorTypeLabel() }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">Sponsor CUSL</dt>
                    <dd class="m-0 mt-0.5 text-sm text-ink">{{ studyForm.get('isSponsorCusl')?.value ? 'Oui' : 'Non' }}</dd>
                  </div>
                </dl>
              </gds-card>

              <gds-card variant="outlined" padding="p-5">
                <h2 class="mb-4 text-lg font-semibold text-ink">Numéros réglementaires</h2>
                <dl class="m-0 flex flex-col gap-3">
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">N° éthique</dt>
                    <dd class="m-0 mt-0.5 font-mono text-sm text-ink">{{ studyForm.get('ethicsNumber')?.value || '—' }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">EudraCT</dt>
                    <dd class="m-0 mt-0.5 font-mono text-sm text-ink">{{ studyForm.get('eudractNumber')?.value || '—' }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">CTIS</dt>
                    <dd class="m-0 mt-0.5 font-mono text-sm text-ink">{{ studyForm.get('ctisNumber')?.value || '—' }}</dd>
                  </div>
                </dl>
              </gds-card>

              <gds-card variant="outlined" padding="p-5">
                <h2 class="mb-4 text-lg font-semibold text-ink">Équipe et science</h2>
                <dl class="m-0 flex flex-col gap-3">
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">Sponsor</dt>
                    <dd class="m-0 mt-0.5 text-sm text-ink">{{ studyForm.get('sponsor')?.value || '—' }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">Investigateur principal</dt>
                    <dd class="m-0 mt-0.5 text-sm text-ink">{{ studyForm.get('principalInvestigator')?.value || '—' }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">Aire thérapeutique</dt>
                    <dd class="m-0 mt-0.5 text-sm text-ink">{{ studyForm.get('therapeuticArea')?.value || '—' }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">Phase</dt>
                    <dd class="m-0 mt-0.5 text-sm text-ink">{{ phaseLabel() }}</dd>
                  </div>
                </dl>
              </gds-card>

              <gds-card variant="outlined" padding="p-5">
                <h2 class="mb-4 text-lg font-semibold text-ink">Dates et inclusions</h2>
                <dl class="m-0 flex flex-col gap-3">
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">Date de début</dt>
                    <dd class="m-0 mt-0.5 text-sm text-ink">{{ formatDateValue(studyForm.get('startDate')?.value) }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">Date de fin</dt>
                    <dd class="m-0 mt-0.5 text-sm text-ink">{{ formatDateValue(studyForm.get('endDate')?.value) }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs uppercase tracking-wide text-ink-faint">Objectif d'inclusion</dt>
                    <dd class="m-0 mt-0.5 text-sm text-ink">{{ studyForm.get('targetEnrollment')?.value ?? '—' }} patients</dd>
                  </div>
                </dl>
              </gds-card>

              @if (studyForm.get('description')?.value) {
                <gds-card variant="outlined" padding="p-5" class="lg:col-span-2">
                  <h2 class="mb-4 text-lg font-semibold text-ink">Description</h2>
                  <p class="m-0 whitespace-pre-wrap text-sm text-ink-soft">{{ studyForm.get('description')?.value }}</p>
                </gds-card>
              }
            </div>

            <div class="flex justify-between">
              <gds-button variant="secondary" (click)="prevStep()">
                <gds-icon gdsIconLeading name="chevron-left" [size]="18" />
                Précédent
              </gds-button>
              <gds-button [loading]="isSubmitting()" [disabled]="studyForm.invalid || !customFieldsValid()" (click)="onSubmit()">
                <gds-icon gdsIconLeading [name]="isEditMode() ? 'check' : 'plus'" [size]="18" />
                {{ isEditMode() ? 'Enregistrer les modifications' : submitLabel }}
              </gds-button>
            </div>

          </div>
        }
      }
    </div>
  `,
})
export class StudyFormComponent implements OnInit {

  private readonly studyService   = inject(StudyService);
  private readonly route          = inject(ActivatedRoute);
  private readonly router         = inject(Router);
  private readonly fb             = inject(FormBuilder);
  private readonly toasts         = inject(GdsToastService);
  private readonly exchangeRequests = inject(ExchangeRequestsService);

  /** Demande d'échange à l'origine de la création ({@code ?fromRequest=<id>}), sinon null. */
  protected readonly fromRequestId = signal<string | null>(null);
  protected readonly fromRequestRef = computed(() => { const id = this.fromRequestId(); return id ? exchangeReference(id) : ''; });

  // ─── Options de dropdowns ───────────────────────────────────
  protected readonly studyTypeOptions   = STUDY_TYPE_OPTIONS;
  protected readonly sponsorTypeOptions = SPONSOR_TYPE_OPTIONS;
  protected readonly studyPhaseOptions  = STUDY_PHASE_OPTIONS;

  /** Label du bouton de soumission (mode création). */
  protected readonly submitLabel = "Créer l'étude";

  // ─── État réactif (signals) ──────────────────────────────────
  /** true si la route contient un paramètre :id (mode EDIT). */
  protected readonly isEditMode     = signal(false);
  /** Données de l'étude préchargées en mode EDIT. */
  protected readonly studyData      = signal<StudyResponse | null>(null);
  /** true pendant le chargement des données en mode EDIT. */
  protected readonly isLoadingStudy = signal(false);
  /** true pendant la soumission du formulaire. */
  protected readonly isSubmitting   = signal(false);
  /** Valeurs des champs configurables et leur validité. */
  protected readonly customFields      = signal<Record<string, unknown>>({});
  protected readonly customFieldsValid = signal(true);
  /** Index de l'étape active de l'étape active (0-based). */
  protected activeStepIndex         = 0;
  /** Libellés des étapes du formulaire. */
  protected readonly steps = ['Identification', 'Détails scientifiques', 'Confirmation'];

  private studyId: string | null = null;

  // ─── Formulaire réactif ─────────────────────────────────────
  protected readonly studyForm = this.fb.group({
    // Étape 1 — Identification
    title:              ['', [Validators.required, Validators.minLength(3)]],
    acronym:            [''],
    studyType:          [null as StudyType | null, Validators.required],
    sponsorType:        [null as SponsorType | null, Validators.required],
    isSponsorCusl:      [false],
    ethicsNumber:       [''],
    eudractNumber:      [''],
    ctisNumber:         [''],
    // Étape 2 — Détails
    sponsor:            [''],
    principalInvestigator: [''],
    therapeuticArea:    [''],
    phase:              [null as StudyPhase | null],
    startDate:          [null as Date | null],
    endDate:            [null as Date | null],
    targetEnrollment:   [null as number | null],
    description:        [''],
  });

  /** Raccourci vers les contrôles du formulaire. */
  protected get f(): { [key: string]: FormControl } {
    return this.studyForm.controls as { [key: string]: FormControl };
  }

  /** Sous-titre de l'en-tête (numéro et titre de l'étude en modification). */
  protected readonly subtitle = computed(() => {
    const study = this.studyData();
    return this.isEditMode() && study ? `${study.studyNumber} — ${study.title}` : '';
  });

  // ─── Computed labels pour le récapitulatif ──────────────────

  /** Libellé du type d'étude sélectionné. */
  protected readonly studyTypeLabel = computed(() => {
    const v = this.studyForm.get('studyType')?.value;
    return STUDY_TYPE_OPTIONS.find(o => o.value === v)?.label ?? '—';
  });

  /** Libellé du type de sponsor sélectionné. */
  protected readonly sponsorTypeLabel = computed(() => {
    const v = this.studyForm.get('sponsorType')?.value;
    return SPONSOR_TYPE_OPTIONS.find(o => o.value === v)?.label ?? '—';
  });

  /** Libellé de la phase sélectionnée. */
  protected readonly phaseLabel = computed(() => {
    const v = this.studyForm.get('phase')?.value;
    return STUDY_PHASE_OPTIONS.find(o => o.value === v)?.label ?? '—';
  });

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.isEditMode.set(true);
      this.studyId = id;
      this.loadStudyForEdit(id);
    } else {
      const from = this.route.snapshot.queryParamMap.get('fromRequest');
      if (from) {
        this.fromRequestId.set(from);
        this.prefillFromRequest(from);
      }
    }
  }

  /**
   * Préremplit titre et description depuis la demande d'échange (le serveur ne fournit ni promoteur ni organisation :
   * ces champs restent à saisir). Un échec n'empêche pas la saisie manuelle.
   *
   * @param requestId identifiant de la demande d'échange
   */
  private prefillFromRequest(requestId: string): void {
    this.exchangeRequests.get(requestId).subscribe({
      next: r => this.studyForm.patchValue({ title: r.title, description: r.description ?? '' }),
      error: () => this.toasts.warning('Préremplissage impossible : saisissez les informations.'),
    });
  }

  /**
   * Après création : lie la demande d'échange d'origine puis y revient ; si la liaison échoue, l'étude reste créée et on
   * ouvre sa fiche avec un avertissement.
   *
   * @param studyId identifiant de l'étude créée
   * @returns true si la création a été traitée comme issue d'une demande
   */
  private linkAndReturn(studyId: string): boolean {
    const requestId = this.fromRequestId();
    if (!requestId) { return false; }
    this.exchangeRequests.linkStudy(requestId, studyId).subscribe({
      next: () => this.router.navigate(['/exchange-requests', requestId]),
      error: () => {
        this.toasts.error('Étude créée, mais la demande n\'a pas pu y être liée : liez-la depuis la demande.');
        this.router.navigate(['/studies', studyId]);
      },
    });
    return true;
  }

  /**
   * Charge les données de l'étude existante pour préremplir le formulaire.
   *
   * @param id UUID de l'étude à modifier
   */
  private loadStudyForEdit(id: string): void {
    this.isLoadingStudy.set(true);
    this.studyService.getStudy(id).subscribe({
      next: (study) => {
        this.studyData.set(study);
        this.studyForm.patchValue({
          title:                 study.title,
          acronym:               study.acronym ?? '',
          studyType:             study.studyType,
          sponsorType:           study.sponsorType,
          isSponsorCusl:         study.isSponsorCusl,
          ethicsNumber:          study.ethicsNumber ?? '',
          eudractNumber:         study.eudractNumber ?? '',
          ctisNumber:            study.ctisNumber ?? '',
          sponsor:               study.sponsor,
          principalInvestigator: study.principalInvestigator,
          therapeuticArea:       study.therapeuticArea ?? '',
          phase:                 study.phase,
          startDate:             study.startDate ? new Date(study.startDate) : null,
          endDate:               study.endDate   ? new Date(study.endDate)   : null,
          targetEnrollment:      study.targetEnrollment ?? null,
          description:           study.description ?? '',
        });
        this.customFields.set({ ...(study.customFields ?? {}) });
        this.isLoadingStudy.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement étude', err);
        this.toasts.error('Impossible de charger les données de l\'étude.');
        this.isLoadingStudy.set(false);
      },
    });
  }

  /**
   * Vérifie si l'étape 1 est invalide (champs obligatoires manquants).
   *
   * @returns true si title, studyType ou sponsorType est invalide
   */
  protected isStep1Invalid(): boolean {
    return this.f['title'].invalid || this.f['studyType'].invalid || this.f['sponsorType'].invalid;
  }

  /** Passe à l'étape suivante. */
  protected nextStep(): void {
    if (this.activeStepIndex < 2) {
      this.activeStepIndex++;
    }
  }

  /** Revient à l'étape précédente. */
  protected prevStep(): void {
    if (this.activeStepIndex > 0) {
      this.activeStepIndex--;
    }
  }

  /**
   * Formate une valeur Date ou string ISO pour l'affichage dans le récapitulatif.
   *
   * @param value Date object ou string ISO
   * @returns chaîne formatée dd/MM/yyyy ou '—'
   */
  protected formatDateValue(value: Date | string | null | undefined): string {
    if (!value) return '—';
    const d = value instanceof Date ? value : new Date(value);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  /**
   * Formate une Date en string ISO yyyy-MM-dd pour l'API.
   *
   * @param date objet Date
   * @returns string ISO ou undefined
   */
  private toIsoDate(date: Date | null | undefined): string | undefined {
    if (!date) return undefined;
    const d = date instanceof Date ? date : new Date(date);
    return d.toISOString().split('T')[0];
  }

  /**
   * Soumet le formulaire — crée ou met à jour l'étude selon le mode.
   * Navigue vers la page de détail après succès.
   */
  protected onSubmit(): void {
    if (this.studyForm.invalid) {
      this.studyForm.markAllAsTouched();
      return;
    }

    const values = this.studyForm.getRawValue();
    const request: StudyCreateRequest = {
      title:                 values.title!,
      acronym:               values.acronym || undefined,
      studyType:             values.studyType!,
      sponsorType:           values.sponsorType!,
      sponsor:               values.sponsor || '',
      principalInvestigator: values.principalInvestigator || '',
      therapeuticArea:       values.therapeuticArea || undefined,
      phase:                 values.phase ?? StudyPhase.NA,
      startDate:             this.toIsoDate(values.startDate),
      endDate:               this.toIsoDate(values.endDate),
      targetEnrollment:      values.targetEnrollment ?? undefined,
      isSponsorCusl:         values.isSponsorCusl ?? false,
      description:           values.description || undefined,
      ethicsNumber:          values.ethicsNumber || undefined,
      eudractNumber:         values.eudractNumber || undefined,
      ctisNumber:            values.ctisNumber || undefined,
      customFields:          this.customFields(),
    };

    this.isSubmitting.set(true);

    if (this.isEditMode() && this.studyId) {
      this.studyService.updateStudy(this.studyId, request).subscribe({
        next: (study) => {
          this.toasts.success('Étude mise à jour avec succès.');
          this.isSubmitting.set(false);
          this.router.navigate(['/studies', study.id]);
        },
        error: (err) => {
          console.error('Erreur mise à jour étude', err);
          this.toasts.error('Impossible de mettre à jour l\'étude.');
          this.isSubmitting.set(false);
        },
      });
    } else {
      this.studyService.createStudy(request).subscribe({
        next: (study) => {
          this.toasts.success(`L'étude ${study.studyNumber} a été créée avec succès.`);
          this.isSubmitting.set(false);
          if (!this.linkAndReturn(study.id)) {
            this.router.navigate(['/studies', study.id]);
          }
        },
        error: (err) => {
          console.error('Erreur création étude', err);
          this.toasts.error('Impossible de créer l’étude.');
          this.isSubmitting.set(false);
        },
      });
    }
  }

  /** Retourne à la liste des études ou au détail en mode EDIT. */
  protected goBack(): void {
    if (this.isEditMode() && this.studyId) {
      this.router.navigate(['/studies', this.studyId]);
    } else {
      this.router.navigate(['/studies']);
    }
  }
}
