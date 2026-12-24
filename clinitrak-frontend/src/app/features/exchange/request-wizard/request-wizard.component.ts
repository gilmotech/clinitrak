import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsInputNumber, GdsSelect, GdsTextarea } from '@gilmotech/design-system';
import { GtAlert } from '@gilmotech/design-system/app';
import { GdsFileDrop } from '@gilmotech/design-system/file-drop';
import { ExchangeService } from '../../../core/services/exchange.service';
import {
  ExchangeRequestType,
  REQUEST_TYPE_OPTIONS,
  TARGET_MODULE_OPTIONS,
  TargetModule,
} from '../../../core/models/exchange.model';

/** Message d'alerte affiché au-dessus de l'étape. */
interface WizardMessage {
  variant: 'warning' | 'danger';
  summary: string;
  detail: string;
}

/** Options de phase d'étude. */
const STUDY_PHASE_OPTIONS = [
  { label: 'Phase I',   value: 'PHASE_I' },
  { label: 'Phase II',  value: 'PHASE_II' },
  { label: 'Phase III', value: 'PHASE_III' },
  { label: 'Phase IV',  value: 'PHASE_IV' },
  { label: 'Non applicable', value: 'NA' },
];

/**
 * Assistant de soumission en 6 étapes pour le portail Exchange.
 *
 * <p>Le design system n'a pas de stepper : l'indicateur d'étapes est une liste ordonnée Tailwind.
 * Guide l'utilisateur externe à travers la création d'une demande :
 * type → protocole → équipe → documents → déclarations → validation.
 */
@Component({
  selector: 'app-request-wizard',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    GdsButton,
    GdsCard,
    GdsCheckbox,
    GdsIcon,
    GdsInput,
    GdsInputNumber,
    GdsSelect,
    GdsTextarea,
    GdsFileDrop,
    GtAlert,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="min-h-screen bg-canvas p-6">
      <div class="mx-auto max-w-3xl">

        <!-- Titre -->
        <div class="mb-8">
          <a routerLink="/exchange" class="text-sm text-brand-700 hover:underline">
            &larr; Retour à l'accueil Exchange
          </a>
          <h1 class="m-0 mt-2 text-2xl font-bold text-ink">Nouvelle demande</h1>
        </div>

        <!-- Indicateur d'étapes (pas de stepper dans le design system) -->
        <nav aria-label="Progression de la demande" class="mb-8">
          <ol class="m-0 flex list-none items-start gap-2 p-0">
            @for (step of steps; track step.label; let i = $index) {
              <li class="flex flex-1 flex-col items-center gap-1 text-center" [attr.aria-current]="i === activeStep() ? 'step' : null">
                <span
                  class="flex size-8 items-center justify-center rounded-full border text-sm font-semibold"
                  [class]="i === activeStep()
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : i < activeStep()
                      ? 'border-brand-600 bg-brand-50 text-brand-700'
                      : 'border-border bg-surface text-ink-faint'"
                >
                  @if (i < activeStep()) {
                    <gds-icon name="check" [size]="16" aria-hidden="true" />
                    <span class="sr-only">Étape terminée :</span>
                  } @else {
                    {{ i + 1 }}
                  }
                </span>
                <span class="text-xs" [class]="i === activeStep() ? 'font-semibold text-ink' : 'text-ink-soft'">{{ step.label }}</span>
              </li>
            }
          </ol>
        </nav>

        <!-- Messages -->
        @if (messages().length > 0) {
          <div class="mb-4 flex flex-col gap-2">
            @for (m of messages(); track m.detail) {
              <gt-alert [variant]="m.variant" [heading]="m.summary">{{ m.detail }}</gt-alert>
            }
          </div>
        }

        <!-- Contenu des étapes -->
        <gds-card variant="elevated" padding="p-8">

          <!-- Étape 1 : Type de demande -->
          @if (activeStep() === 0) {
            <h2 class="m-0 mb-6 text-xl font-semibold text-ink">Étape 1 — Type de demande</h2>

            <div class="mb-6">
              <p class="m-0 mb-3 text-sm font-medium text-ink" id="lbl-module">Module cible *</p>
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2" role="group" aria-labelledby="lbl-module">
                @for (opt of targetModuleOptions; track opt.value) {
                  <button
                    type="button"
                    class="cursor-pointer rounded-card border-2 p-4 text-left text-ink transition-colors"
                    [class]="wizardData()['targetModule'] === opt.value ? 'border-brand-600 bg-brand-50' : 'border-border bg-surface hover:bg-muted'"
                    [attr.aria-pressed]="wizardData()['targetModule'] === opt.value"
                    (click)="setWizardField('targetModule', opt.value)"
                  >
                    <span class="font-semibold">{{ opt.label }}</span>
                  </button>
                }
              </div>
            </div>

            <div>
              <p class="m-0 mb-3 text-sm font-medium text-ink" id="lbl-type">Type de demande *</p>
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2" role="group" aria-labelledby="lbl-type">
                @for (opt of requestTypeOptions; track opt.value) {
                  <button
                    type="button"
                    class="cursor-pointer rounded-card border-2 p-4 text-left text-ink transition-colors"
                    [class]="wizardData()['requestType'] === opt.value ? 'border-brand-600 bg-brand-50' : 'border-border bg-surface hover:bg-muted'"
                    [attr.aria-pressed]="wizardData()['requestType'] === opt.value"
                    (click)="setWizardField('requestType', opt.value)"
                  >
                    <span class="font-semibold">{{ opt.label }}</span>
                  </button>
                }
              </div>
            </div>
          }

          <!-- Étape 2 : Protocole -->
          @if (activeStep() === 1) {
            <h2 class="m-0 mb-6 text-xl font-semibold text-ink">Étape 2 — Informations sur le protocole</h2>
            <form [formGroup]="protocolForm" class="flex flex-col gap-5">
              <gds-input
                formControlName="title"
                label="Titre de l'étude"
                required
                placeholder="Titre complet de l'étude"
                [error]="protocolForm.controls.title.dirty && protocolForm.controls.title.errors?.['required'] ? 'Obligatoire' : ''"
              />
              <gds-textarea formControlName="description" label="Description" placeholder="Résumé du protocole..." [rows]="4" />
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <gds-select
                  formControlName="studyPhase"
                  label="Phase"
                  [options]="studyPhaseOptions"
                  optionLabel="label"
                  optionValue="value"
                  placeholder="Sélectionner"
                />
                <gds-input-number formControlName="expectedPatients" label="Patients prévus" [min]="1" placeholder="Nombre" />
              </div>
            </form>
          }

          <!-- Étape 3 : Équipe -->
          @if (activeStep() === 2) {
            <h2 class="m-0 mb-6 text-xl font-semibold text-ink">Étape 3 — Équipe de recherche</h2>
            <form [formGroup]="teamForm" class="flex flex-col gap-5">
              <gds-input
                formControlName="principalInvestigator"
                label="Investigateur principal"
                required
                placeholder="Dr. Prénom Nom"
                [error]="teamForm.controls.principalInvestigator.dirty && teamForm.controls.principalInvestigator.errors?.['required'] ? 'Obligatoire' : ''"
              />
              <gds-input
                formControlName="institution"
                label="Institution"
                required
                placeholder="Nom de l'institution"
                [error]="teamForm.controls.institution.dirty && teamForm.controls.institution.errors?.['required'] ? 'Obligatoire' : ''"
              />
              <gds-input
                formControlName="coInvestigators"
                label="Co-investigateurs"
                placeholder="Séparés par des virgules"
                hint="Entrez plusieurs noms séparés par des virgules"
              />
            </form>
          }

          <!-- Étape 4 : Documents -->
          @if (activeStep() === 3) {
            <h2 class="m-0 mb-6 text-xl font-semibold text-ink">Étape 4 — Documents</h2>
            <gds-file-drop
              multiple
              icon="file-text"
              label="Glissez vos fichiers ici ou cliquez pour sélectionner"
              dropLabel="Déposez pour ajouter"
              browseLabel="Sélectionner des fichiers"
              (files)="onFilesSelected($event)"
            />

            @if (selectedFiles().length > 0) {
              <div class="mt-4 flex flex-col gap-2">
                <p class="m-0 text-sm font-medium text-ink">Fichiers sélectionnés :</p>
                @for (file of selectedFiles(); track file.name) {
                  <div class="flex items-center justify-between rounded-control bg-muted px-4 py-2">
                    <div class="flex items-center gap-2">
                      <gds-icon name="file-text" [size]="18" class="text-brand-700" aria-hidden="true" />
                      <span class="text-sm text-ink">{{ file.name }}</span>
                    </div>
                    <span class="text-xs text-ink-faint">{{ formatFileSize(file.size) }}</span>
                  </div>
                }
              </div>
            }
          }

          <!-- Étape 5 : Déclarations -->
          @if (activeStep() === 4) {
            <h2 class="m-0 mb-6 text-xl font-semibold text-ink">Étape 5 — Déclarations</h2>
            <form [formGroup]="declarationsForm" class="flex flex-col gap-4">
              <div class="rounded-card bg-muted p-4">
                <gds-checkbox
                  formControlName="rgpdCompliance"
                  label="Je confirme que cette étude respecte le Règlement Général sur la Protection des Données (RGPD) et les législations applicables en matière de protection des données personnelles."
                />
              </div>
              <div class="rounded-card bg-muted p-4">
                <gds-checkbox
                  formControlName="institutionAuthorization"
                  label="Je déclare avoir obtenu l'autorisation de mon institution pour soumettre cette demande et mener cette recherche dans les locaux concernés."
                />
              </div>
              <div class="rounded-card bg-muted p-4">
                <gds-checkbox
                  formControlName="noConflictOfInterest"
                  label="Je déclare l'absence de conflit d'intérêt susceptible d'influencer les résultats ou la conduite de cette étude."
                />
              </div>
            </form>
          }

          <!-- Étape 6 : Validation / Résumé -->
          @if (activeStep() === 5) {
            <h2 class="m-0 mb-6 text-xl font-semibold text-ink">Étape 6 — Récapitulatif et validation</h2>
            <div class="flex flex-col gap-4">

              <div class="rounded-card bg-muted p-4">
                <p class="m-0 mb-3 text-xs font-semibold uppercase text-ink-faint">Type de demande</p>
                <div class="grid grid-cols-2 gap-2 text-sm">
                  <span class="text-ink-faint">Module cible :</span>
                  <span class="font-medium text-ink">{{ getModuleLabel(wizardData()['targetModule']) }}</span>
                  <span class="text-ink-faint">Type :</span>
                  <span class="font-medium text-ink">{{ getRequestTypeLabel(wizardData()['requestType']) }}</span>
                </div>
              </div>

              <div class="rounded-card bg-muted p-4">
                <p class="m-0 mb-3 text-xs font-semibold uppercase text-ink-faint">Protocole</p>
                <div class="grid grid-cols-2 gap-2 text-sm">
                  <span class="text-ink-faint">Titre :</span>
                  <span class="font-medium text-ink">{{ protocolForm.value.title || '—' }}</span>
                  <span class="text-ink-faint">Phase :</span>
                  <span class="font-medium text-ink">{{ protocolForm.value.studyPhase || '—' }}</span>
                  <span class="text-ink-faint">Patients prévus :</span>
                  <span class="font-medium text-ink">{{ protocolForm.value.expectedPatients || '—' }}</span>
                </div>
              </div>

              <div class="rounded-card bg-muted p-4">
                <p class="m-0 mb-3 text-xs font-semibold uppercase text-ink-faint">Équipe</p>
                <div class="grid grid-cols-2 gap-2 text-sm">
                  <span class="text-ink-faint">Investigateur principal :</span>
                  <span class="font-medium text-ink">{{ teamForm.value.principalInvestigator || '—' }}</span>
                  <span class="text-ink-faint">Institution :</span>
                  <span class="font-medium text-ink">{{ teamForm.value.institution || '—' }}</span>
                </div>
              </div>

              <div class="rounded-card bg-muted p-4">
                <p class="m-0 mb-3 text-xs font-semibold uppercase text-ink-faint">Documents joints</p>
                @if (selectedFiles().length === 0) {
                  <p class="m-0 text-sm text-ink-faint">Aucun document joint</p>
                } @else {
                  <ul class="m-0 flex list-none flex-col gap-1 p-0 text-sm">
                    @for (file of selectedFiles(); track file.name) {
                      <li class="text-ink">{{ file.name }} ({{ formatFileSize(file.size) }})</li>
                    }
                  </ul>
                }
              </div>

              <gt-alert variant="info">
                En cliquant sur « Soumettre la demande », vous confirmez que les informations
                fournies sont exactes et vous engagez à respecter les conditions du portail.
              </gt-alert>
            </div>
          }

        </gds-card>

        <!-- Navigation -->
        <div class="mt-6 flex justify-between">
          <gds-button variant="secondary" [disabled]="activeStep() === 0" (click)="prevStep()">
            <gds-icon gdsIconLeading name="chevron-left" [size]="18" />
            Précédent
          </gds-button>
          @if (activeStep() < steps.length - 1) {
            <gds-button (click)="nextStep()">
              Suivant
              <gds-icon gdsIconTrailing name="chevron-right" [size]="18" />
            </gds-button>
          } @else {
            <gds-button [loading]="isSubmitting()" (click)="submitRequest()">
              Soumettre la demande
              <gds-icon gdsIconTrailing name="check" [size]="18" />
            </gds-button>
          }
        </div>

      </div>
    </div>
  `,
})
export class RequestWizardComponent {

  private readonly exchangeService = inject(ExchangeService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  /** Étapes du wizard. */
  protected readonly steps = [
    { label: 'Type' },
    { label: 'Protocole' },
    { label: 'Équipe' },
    { label: 'Documents' },
    { label: 'Déclarations' },
    { label: 'Validation' },
  ];

  /** Index de l'étape courante. */
  protected readonly activeStep = signal(0);

  /** Données agrégées du wizard (étapes 1 et partielles). */
  protected readonly wizardData = signal<Record<string, unknown>>({});

  /** Fichiers sélectionnés pour l'upload. */
  protected readonly selectedFiles = signal<File[]>([]);

  /** Indique si la soumission finale est en cours. */
  protected readonly isSubmitting = signal(false);

  /** Messages d'erreur. */
  protected readonly messages = signal<WizardMessage[]>([]);

  protected readonly targetModuleOptions = TARGET_MODULE_OPTIONS;
  protected readonly requestTypeOptions = REQUEST_TYPE_OPTIONS;
  protected readonly studyPhaseOptions = STUDY_PHASE_OPTIONS;

  protected readonly protocolForm = this.fb.group({
    title:            ['', Validators.required],
    description:      [''],
    studyPhase:       [''],
    expectedPatients: [null as number | null],
  });

  protected readonly teamForm = this.fb.group({
    principalInvestigator: ['', Validators.required],
    institution:           ['', Validators.required],
    coInvestigators:       [''],
  });

  protected readonly declarationsForm = this.fb.group({
    rgpdCompliance:          [false],
    institutionAuthorization:[false],
    noConflictOfInterest:    [false],
  });

  /**
   * Définit une valeur dans wizardData.
   *
   * @param key Clé du champ
   * @param value Valeur à stocker
   */
  protected setWizardField(key: string, value: unknown): void {
    this.wizardData.update(data => ({ ...data, [key]: value }));
  }

  /**
   * Avance à l'étape suivante après validation basique.
   */
  protected nextStep(): void {
    const step = this.activeStep();
    if (step === 0) {
      if (!this.wizardData()['targetModule'] || !this.wizardData()['requestType']) {
        this.messages.set([{ variant: 'warning', summary: 'Sélection requise', detail: 'Veuillez sélectionner le module cible et le type de demande.' }]);
        return;
      }
    }
    if (step === 1 && this.protocolForm.invalid) {
      this.protocolForm.markAllAsTouched();
      this.messages.set([{ variant: 'warning', summary: 'Champs requis', detail: 'Veuillez renseigner le titre de l\'étude.' }]);
      return;
    }
    if (step === 2 && this.teamForm.invalid) {
      this.teamForm.markAllAsTouched();
      this.messages.set([{ variant: 'warning', summary: 'Champs requis', detail: 'Investigateur principal et institution sont obligatoires.' }]);
      return;
    }
    this.messages.set([]);
    this.activeStep.update(s => Math.min(s + 1, this.steps.length - 1));
  }

  /** Revient à l'étape précédente. */
  protected prevStep(): void {
    this.messages.set([]);
    this.activeStep.update(s => Math.max(s - 1, 0));
  }

  /**
   * Traite la sélection de fichiers.
   *
   * @param files Fichiers acceptés par la zone de dépôt
   */
  protected onFilesSelected(files: File[]): void {
    this.selectedFiles.set(files);
  }

  /**
   * Formate une taille en octets pour l'affichage.
   *
   * @param bytes Taille en octets
   * @returns Chaîne formatée (ex: "1.2 Mo")
   */
  protected formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  }

  /**
   * Retourne le label lisible d'un TargetModule.
   *
   * @param value Valeur de l'enum
   */
  protected getModuleLabel(value: unknown): string {
    return TARGET_MODULE_OPTIONS.find(o => o.value === value)?.label ?? String(value ?? '—');
  }

  /**
   * Retourne le label lisible d'un ExchangeRequestType.
   *
   * @param value Valeur de l'enum
   */
  protected getRequestTypeLabel(value: unknown): string {
    return REQUEST_TYPE_OPTIONS.find(o => o.value === value)?.label ?? String(value ?? '—');
  }

  /**
   * Soumet la demande finale.
   * Crée la demande puis appelle submitRequest pour la passer en SUBMITTED.
   */
  protected submitRequest(): void {
    this.isSubmitting.set(true);
    this.messages.set([]);

    const rawPayload = {
      ...this.wizardData(),
      ...this.protocolForm.value,
      ...this.teamForm.value,
    };
    // Supprimer les valeurs null pour satisfaire Partial<ExchangeRequest>
    const payload = Object.fromEntries(
      Object.entries(rawPayload).filter(([, v]) => v !== null)
    );

    this.exchangeService.createRequest(payload as Partial<import('../../../core/models/exchange.model').ExchangeRequest>).subscribe({
      next: (req) => {
        this.exchangeService.submitRequest(req.id).subscribe({
          next: () => {
            this.isSubmitting.set(false);
            this.router.navigate(['/exchange/tracking']);
          },
          error: () => {
            this.isSubmitting.set(false);
            this.router.navigate(['/exchange/tracking']);
          },
        });
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.messages.set([{
          variant: 'danger',
          summary: 'Erreur',
          detail: err.error?.detail ?? 'Erreur lors de la soumission. Veuillez réessayer.',
        }]);
      },
    });
  }
}
