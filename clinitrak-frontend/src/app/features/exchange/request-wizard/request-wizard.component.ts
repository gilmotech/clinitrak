import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { StepsModule } from 'primeng/steps';
import { CardModule } from 'primeng/card';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextareaModule } from 'primeng/inputtextarea';
import { CheckboxModule } from 'primeng/checkbox';
import { ButtonModule } from 'primeng/button';
import { MessagesModule } from 'primeng/messages';
import { Message } from 'primeng/api';
import { ExchangeService } from '../../../core/services/exchange.service';
import {
  ExchangeRequestType,
  REQUEST_TYPE_OPTIONS,
  TARGET_MODULE_OPTIONS,
  TargetModule,
} from '../../../core/models/exchange.model';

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
 * <p>Guide l'utilisateur externe à travers la création d'une demande :
 * type → protocole → équipe → documents → déclarations → validation.
 */
@Component({
  selector: 'app-request-wizard',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    StepsModule,
    CardModule,
    DropdownModule,
    InputTextModule,
    InputNumberModule,
    InputTextareaModule,
    CheckboxModule,
    ButtonModule,
    MessagesModule,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="min-h-screen bg-gray-50 p-6">
      <div class="max-w-3xl mx-auto">

        <!-- Titre -->
        <div class="mb-8">
          <a routerLink="/exchange" class="text-blue-600 hover:underline text-sm">
            &larr; Retour à l'accueil Exchange
          </a>
          <h1 class="text-2xl font-bold text-gray-900 mt-2">Nouvelle demande</h1>
        </div>

        <!-- Steps -->
        <p-steps [model]="steps" [activeIndex]="activeStep()" styleClass="mb-8" [readonly]="true" />

        <!-- Messages -->
        @if (messages().length > 0) {
          <p-messages [value]="messages()" styleClass="mb-4" />
        }

        <!-- Contenu des étapes -->
        <div class="bg-white rounded-xl shadow p-8">

          <!-- Étape 1 : Type de demande -->
          @if (activeStep() === 0) {
            <h2 class="text-xl font-semibold text-gray-800 mb-6">
              Étape 1 — Type de demande
            </h2>

            <div class="mb-6">
              <p class="text-sm font-medium text-gray-700 mb-3">Module cible *</p>
              <div class="grid grid-cols-2 gap-4">
                @for (opt of targetModuleOptions; track opt.value) {
                  <div
                    class="border-2 rounded-xl p-4 cursor-pointer transition-all"
                    [class.border-blue-500]="wizardData()['targetModule'] === opt.value"
                    [class.border-gray-200]="wizardData()['targetModule'] !== opt.value"
                    [class.bg-blue-50]="wizardData()['targetModule'] === opt.value"
                    (click)="setWizardField('targetModule', opt.value)"
                  >
                    <p class="font-semibold text-gray-800">{{ opt.label }}</p>
                  </div>
                }
              </div>
            </div>

            <div class="mb-6">
              <p class="text-sm font-medium text-gray-700 mb-3">Type de demande *</p>
              <div class="grid grid-cols-2 gap-4">
                @for (opt of requestTypeOptions; track opt.value) {
                  <div
                    class="border-2 rounded-xl p-4 cursor-pointer transition-all"
                    [class.border-blue-500]="wizardData()['requestType'] === opt.value"
                    [class.border-gray-200]="wizardData()['requestType'] !== opt.value"
                    [class.bg-blue-50]="wizardData()['requestType'] === opt.value"
                    (click)="setWizardField('requestType', opt.value)"
                  >
                    <p class="font-semibold text-gray-800">{{ opt.label }}</p>
                  </div>
                }
              </div>
            </div>
          }

          <!-- Étape 2 : Protocole -->
          @if (activeStep() === 1) {
            <h2 class="text-xl font-semibold text-gray-800 mb-6">
              Étape 2 — Informations sur le protocole
            </h2>
            <form [formGroup]="protocolForm" class="space-y-5">
              <div class="flex flex-col gap-1.5">
                <label for="title" class="text-sm font-medium text-gray-700">Titre de l'étude *</label>
                <input pInputText id="title" formControlName="title" placeholder="Titre complet de l'étude" class="w-full" />
                @if (protocolForm.controls.title.dirty && protocolForm.controls.title.errors?.['required']) {
                  <small class="text-red-500">Obligatoire</small>
                }
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="description" class="text-sm font-medium text-gray-700">Description</label>
                <textarea
                  pInputTextarea
                  id="description"
                  formControlName="description"
                  placeholder="Résumé du protocole..."
                  rows="4"
                  class="w-full"
                ></textarea>
              </div>
              <div class="grid grid-cols-2 gap-4">
                <div class="flex flex-col gap-1.5">
                  <label for="studyPhase" class="text-sm font-medium text-gray-700">Phase</label>
                  <p-dropdown
                    inputId="studyPhase"
                    formControlName="studyPhase"
                    [options]="studyPhaseOptions"
                    optionLabel="label"
                    optionValue="value"
                    placeholder="Sélectionner"
                    styleClass="w-full"
                  />
                </div>
                <div class="flex flex-col gap-1.5">
                  <label for="expectedPatients" class="text-sm font-medium text-gray-700">Patients prévus</label>
                  <p-inputNumber
                    inputId="expectedPatients"
                    formControlName="expectedPatients"
                    [min]="1"
                    placeholder="Nombre"
                    styleClass="w-full"
                    inputStyleClass="w-full"
                  />
                </div>
              </div>
            </form>
          }

          <!-- Étape 3 : Équipe -->
          @if (activeStep() === 2) {
            <h2 class="text-xl font-semibold text-gray-800 mb-6">
              Étape 3 — Équipe de recherche
            </h2>
            <form [formGroup]="teamForm" class="space-y-5">
              <div class="flex flex-col gap-1.5">
                <label for="principalInvestigator" class="text-sm font-medium text-gray-700">Investigateur principal *</label>
                <input pInputText id="principalInvestigator" formControlName="principalInvestigator" placeholder="Dr. Prénom Nom" class="w-full" />
                @if (teamForm.controls.principalInvestigator.dirty && teamForm.controls.principalInvestigator.errors?.['required']) {
                  <small class="text-red-500">Obligatoire</small>
                }
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="institution" class="text-sm font-medium text-gray-700">Institution *</label>
                <input pInputText id="institution" formControlName="institution" placeholder="Nom de l'institution" class="w-full" />
                @if (teamForm.controls.institution.dirty && teamForm.controls.institution.errors?.['required']) {
                  <small class="text-red-500">Obligatoire</small>
                }
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="coInvestigators" class="text-sm font-medium text-gray-700">Co-investigateurs</label>
                <input pInputText id="coInvestigators" formControlName="coInvestigators" placeholder="Séparés par des virgules" class="w-full" />
                <small class="text-gray-400">Entrez plusieurs noms séparés par des virgules</small>
              </div>
            </form>
          }

          <!-- Étape 4 : Documents -->
          @if (activeStep() === 3) {
            <h2 class="text-xl font-semibold text-gray-800 mb-6">
              Étape 4 — Documents
            </h2>
            <div class="border-2 border-dashed border-gray-300 rounded-xl p-8 text-center">
              <i class="pi pi-upload text-4xl text-gray-400 mb-3 block"></i>
              <p class="text-gray-600 mb-4">Glissez vos fichiers ici ou cliquez pour sélectionner</p>
              <input
                type="file"
                multiple
                (change)="onFilesSelected($event)"
                class="hidden"
                #fileInput
              />
              <p-button
                label="Sélectionner des fichiers"
                icon="pi pi-folder-open"
                severity="secondary"
                (onClick)="fileInput.click()"
              />
            </div>

            @if (selectedFiles().length > 0) {
              <div class="mt-4 space-y-2">
                <p class="text-sm font-medium text-gray-700">Fichiers sélectionnés :</p>
                @for (file of selectedFiles(); track file.name) {
                  <div class="flex items-center justify-between bg-gray-50 rounded-lg px-4 py-2">
                    <div class="flex items-center gap-2">
                      <i class="pi pi-file text-blue-500"></i>
                      <span class="text-sm text-gray-700">{{ file.name }}</span>
                    </div>
                    <span class="text-xs text-gray-400">{{ formatFileSize(file.size) }}</span>
                  </div>
                }
              </div>
            }
          }

          <!-- Étape 5 : Déclarations -->
          @if (activeStep() === 4) {
            <h2 class="text-xl font-semibold text-gray-800 mb-6">
              Étape 5 — Déclarations
            </h2>
            <form [formGroup]="declarationsForm" class="space-y-4">
              <div class="flex items-start gap-3 p-4 bg-gray-50 rounded-xl">
                <p-checkbox
                  formControlName="rgpdCompliance"
                  [binary]="true"
                  inputId="rgpdCompliance"
                />
                <label for="rgpdCompliance" class="text-sm text-gray-700 cursor-pointer">
                  Je confirme que cette étude respecte le Règlement Général sur la Protection des Données (RGPD)
                  et les législations applicables en matière de protection des données personnelles.
                </label>
              </div>
              <div class="flex items-start gap-3 p-4 bg-gray-50 rounded-xl">
                <p-checkbox
                  formControlName="institutionAuthorization"
                  [binary]="true"
                  inputId="institutionAuthorization"
                />
                <label for="institutionAuthorization" class="text-sm text-gray-700 cursor-pointer">
                  Je déclare avoir obtenu l'autorisation de mon institution pour soumettre cette demande
                  et mener cette recherche dans les locaux concernés.
                </label>
              </div>
              <div class="flex items-start gap-3 p-4 bg-gray-50 rounded-xl">
                <p-checkbox
                  formControlName="noConflictOfInterest"
                  [binary]="true"
                  inputId="noConflictOfInterest"
                />
                <label for="noConflictOfInterest" class="text-sm text-gray-700 cursor-pointer">
                  Je déclare l'absence de conflit d'intérêt susceptible d'influencer les résultats
                  ou la conduite de cette étude.
                </label>
              </div>
            </form>
          }

          <!-- Étape 6 : Validation / Résumé -->
          @if (activeStep() === 5) {
            <h2 class="text-xl font-semibold text-gray-800 mb-6">
              Étape 6 — Récapitulatif et validation
            </h2>
            <div class="space-y-4">

              <div class="bg-gray-50 rounded-xl p-4">
                <p class="text-xs text-gray-500 uppercase font-semibold mb-3">Type de demande</p>
                <div class="grid grid-cols-2 gap-2 text-sm">
                  <span class="text-gray-500">Module cible :</span>
                  <span class="font-medium">{{ getModuleLabel(wizardData()['targetModule']) }}</span>
                  <span class="text-gray-500">Type :</span>
                  <span class="font-medium">{{ getRequestTypeLabel(wizardData()['requestType']) }}</span>
                </div>
              </div>

              <div class="bg-gray-50 rounded-xl p-4">
                <p class="text-xs text-gray-500 uppercase font-semibold mb-3">Protocole</p>
                <div class="grid grid-cols-2 gap-2 text-sm">
                  <span class="text-gray-500">Titre :</span>
                  <span class="font-medium">{{ protocolForm.value.title || '—' }}</span>
                  <span class="text-gray-500">Phase :</span>
                  <span class="font-medium">{{ protocolForm.value.studyPhase || '—' }}</span>
                  <span class="text-gray-500">Patients prévus :</span>
                  <span class="font-medium">{{ protocolForm.value.expectedPatients || '—' }}</span>
                </div>
              </div>

              <div class="bg-gray-50 rounded-xl p-4">
                <p class="text-xs text-gray-500 uppercase font-semibold mb-3">Équipe</p>
                <div class="grid grid-cols-2 gap-2 text-sm">
                  <span class="text-gray-500">Investigateur principal :</span>
                  <span class="font-medium">{{ teamForm.value.principalInvestigator || '—' }}</span>
                  <span class="text-gray-500">Institution :</span>
                  <span class="font-medium">{{ teamForm.value.institution || '—' }}</span>
                </div>
              </div>

              <div class="bg-gray-50 rounded-xl p-4">
                <p class="text-xs text-gray-500 uppercase font-semibold mb-3">Documents joints</p>
                @if (selectedFiles().length === 0) {
                  <p class="text-sm text-gray-400">Aucun document joint</p>
                } @else {
                  <ul class="text-sm space-y-1">
                    @for (file of selectedFiles(); track file.name) {
                      <li class="text-gray-700">{{ file.name }} ({{ formatFileSize(file.size) }})</li>
                    }
                  </ul>
                }
              </div>

              <div class="bg-blue-50 border border-blue-200 rounded-xl p-4">
                <p class="text-sm text-blue-700">
                  <i class="pi pi-info-circle mr-2"></i>
                  En cliquant sur "Soumettre la demande", vous confirmez que les informations
                  fournies sont exactes et vous engagez à respecter les conditions du portail.
                </p>
              </div>
            </div>
          }

        </div>

        <!-- Navigation -->
        <div class="flex justify-between mt-6">
          <p-button
            label="Précédent"
            icon="pi pi-chevron-left"
            severity="secondary"
            [disabled]="activeStep() === 0"
            (onClick)="prevStep()"
          />
          @if (activeStep() < steps.length - 1) {
            <p-button
              label="Suivant"
              icon="pi pi-chevron-right"
              iconPos="right"
              (onClick)="nextStep()"
            />
          } @else {
            <p-button
              label="Soumettre la demande"
              icon="pi pi-check"
              iconPos="right"
              [loading]="isSubmitting()"
              (onClick)="submitRequest()"
            />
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
  protected readonly messages = signal<Message[]>([]);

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
        this.messages.set([{ severity: 'warn', summary: 'Sélection requise', detail: 'Veuillez sélectionner le module cible et le type de demande.' }]);
        return;
      }
    }
    if (step === 1 && this.protocolForm.invalid) {
      this.protocolForm.markAllAsTouched();
      this.messages.set([{ severity: 'warn', summary: 'Champs requis', detail: 'Veuillez renseigner le titre de l\'étude.' }]);
      return;
    }
    if (step === 2 && this.teamForm.invalid) {
      this.teamForm.markAllAsTouched();
      this.messages.set([{ severity: 'warn', summary: 'Champs requis', detail: 'Investigateur principal et institution sont obligatoires.' }]);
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
   * @param event Événement de sélection de fichier HTML
   */
  protected onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files) {
      this.selectedFiles.set(Array.from(input.files));
    }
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
          severity: 'error',
          summary: 'Erreur',
          detail: err.error?.detail ?? 'Erreur lors de la soumission. Veuillez réessayer.',
        }]);
      },
    });
  }
}
