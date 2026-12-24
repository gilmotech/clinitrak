import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CalendarModule } from 'primeng/calendar';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { InputTextareaModule } from 'primeng/inputtextarea';
import { CtcService } from '../../../core/services/ctc.service';
import {
  DESK_TYPE_OPTIONS,
  PRIORITY_OPTIONS,
  PRIORITY_SEVERITY,
  REQUEST_STATUS_SEVERITY,
  REQUEST_TYPE_OPTIONS,
  RequestStatus,
  TrialDeskRequest,
} from '../../../core/models/ctc.model';

/**
 * Composant liste des demandes guichet CTC en vue Kanban.
 *
 * <p>Affiche les demandes regroupées en trois colonnes :
 * - <strong>En attente</strong> : statut PENDING
 * - <strong>En cours</strong> : statuts ASSIGNED et IN_PROGRESS
 * - <strong>Terminées/Rejetées</strong> : statuts COMPLETED et REJECTED
 *
 * <p>Propose deux dialogs :
 * - Création d'une nouvelle demande guichet
 * - Assignation d'une demande à un agent CTC
 */
@Component({
  selector: 'app-desk-request-list',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    ButtonModule,
    CalendarModule,
    CardModule,
    DialogModule,
    DropdownModule,
    InputTextModule,
    TagModule,
    InputTextareaModule,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="space-y-6">

      <!-- En-tête -->
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">Guichet CTC</h2>
          <p class="text-sm text-gray-500 mt-1">
            {{ requests().length }} demande(s) au total
          </p>
        </div>
        <p-button
          label="Nouvelle demande"
          icon="pi pi-plus"
          severity="primary"
          (onClick)="openCreateDialog()"
        />
      </div>

      <!-- Chargement -->
      @if (isLoading()) {
        <div class="flex justify-center py-12">
          <i class="pi pi-spin pi-spinner text-4xl text-blue-500"></i>
        </div>
      }

      <!-- Vue Kanban -->
      @if (!isLoading()) {
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">

          <!-- Colonne : En attente -->
          <div class="flex flex-col gap-3">
            <div class="flex items-center gap-2 px-1">
              <span class="w-3 h-3 rounded-full bg-orange-400"></span>
              <h3 class="font-semibold text-gray-700">En attente</h3>
              <span class="ml-auto bg-orange-100 text-orange-700 text-xs font-semibold
                           px-2 py-0.5 rounded-full">
                {{ pendingRequests().length }}
              </span>
            </div>
            @for (req of pendingRequests(); track req.id) {
              <div class="bg-white rounded-xl border border-gray-200 p-4 shadow-sm
                          hover:border-orange-300 transition-colors">
                <ng-container *ngTemplateOutlet="requestCard; context: { $implicit: req }"></ng-container>
                <div class="flex gap-2 mt-3 pt-3 border-t border-gray-100">
                  <p-button
                    label="Assigner"
                    icon="pi pi-user-plus"
                    size="small"
                    severity="secondary"
                    [outlined]="true"
                    (onClick)="openAssignDialog(req)"
                    styleClass="flex-1"
                  />
                </div>
              </div>
            }
            @if (pendingRequests().length === 0) {
              <div class="py-8 text-center text-gray-400 bg-gray-50 rounded-xl border
                          border-dashed border-gray-300">
                <i class="pi pi-inbox text-2xl block mb-1"></i>
                <p class="text-sm">Aucune demande en attente</p>
              </div>
            }
          </div>

          <!-- Colonne : En cours -->
          <div class="flex flex-col gap-3">
            <div class="flex items-center gap-2 px-1">
              <span class="w-3 h-3 rounded-full bg-blue-400"></span>
              <h3 class="font-semibold text-gray-700">En cours</h3>
              <span class="ml-auto bg-blue-100 text-blue-700 text-xs font-semibold
                           px-2 py-0.5 rounded-full">
                {{ assignedRequests().length }}
              </span>
            </div>
            @for (req of assignedRequests(); track req.id) {
              <div class="bg-white rounded-xl border border-gray-200 p-4 shadow-sm
                          hover:border-blue-300 transition-colors">
                <ng-container *ngTemplateOutlet="requestCard; context: { $implicit: req }"></ng-container>
                @if (req.assignedTo) {
                  <div class="flex items-center gap-1 mt-2 text-xs text-gray-500">
                    <i class="pi pi-user"></i>
                    <span>{{ req.assignedTo }}</span>
                  </div>
                }
              </div>
            }
            @if (assignedRequests().length === 0) {
              <div class="py-8 text-center text-gray-400 bg-gray-50 rounded-xl border
                          border-dashed border-gray-300">
                <i class="pi pi-spin pi-spinner text-2xl block mb-1"></i>
                <p class="text-sm">Aucune demande en cours</p>
              </div>
            }
          </div>

          <!-- Colonne : Terminées / Rejetées -->
          <div class="flex flex-col gap-3">
            <div class="flex items-center gap-2 px-1">
              <span class="w-3 h-3 rounded-full bg-gray-400"></span>
              <h3 class="font-semibold text-gray-700">Terminées / Rejetées</h3>
              <span class="ml-auto bg-gray-100 text-gray-700 text-xs font-semibold
                           px-2 py-0.5 rounded-full">
                {{ completedRequests().length }}
              </span>
            </div>
            @for (req of completedRequests(); track req.id) {
              <div class="bg-white rounded-xl border border-gray-200 p-4 shadow-sm opacity-80">
                <ng-container *ngTemplateOutlet="requestCard; context: { $implicit: req }"></ng-container>
              </div>
            }
            @if (completedRequests().length === 0) {
              <div class="py-8 text-center text-gray-400 bg-gray-50 rounded-xl border
                          border-dashed border-gray-300">
                <i class="pi pi-check-circle text-2xl block mb-1"></i>
                <p class="text-sm">Aucune demande terminée</p>
              </div>
            }
          </div>

        </div>
      }

      <!-- Template carte Kanban -->
      <ng-template #requestCard let-req>
        <div class="flex items-start justify-between gap-2 mb-2">
          <div>
            <p class="text-sm font-semibold text-gray-800">{{ req.requestTypeLabel }}</p>
            <p class="text-xs text-gray-500 font-mono mt-0.5">{{ req.studyId | slice:0:8 }}...</p>
          </div>
          <p-tag
            [value]="req.priorityLabel"
            [severity]="getPrioritySeverity(req)"
          />
        </div>
        <p class="text-xs text-gray-600 mb-2">{{ req.requestorName }}</p>
        <div class="flex items-center justify-between">
          <p-tag
            [value]="req.statusLabel"
            [severity]="getStatusSeverity(req)"
          />
          @if (req.deadline) {
            <span class="text-xs text-gray-400">{{ req.deadline | date:'dd/MM/yy' }}</span>
          }
        </div>
      </ng-template>

      <!-- Dialog : Création demande guichet -->
      <p-dialog
        header="Nouvelle demande guichet"
        [(visible)]="showCreateDialog"
        [modal]="true"
        [style]="{ width: '520px' }"
        [draggable]="false"
      >
        <form [formGroup]="createForm" class="space-y-4 pt-2">

          <div class="flex flex-col gap-1">
            <label class="text-sm font-medium text-gray-700">
              ID Étude <span class="text-red-500">*</span>
            </label>
            <input pInputText formControlName="studyId" placeholder="UUID de l'étude" class="w-full font-mono" />
            @if (createForm.get('studyId')?.invalid && createForm.get('studyId')?.touched) {
              <span class="text-xs text-red-500">Ce champ est obligatoire.</span>
            }
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-sm font-medium text-gray-700">
              Type de guichet <span class="text-red-500">*</span>
            </label>
            <p-dropdown
              formControlName="deskType"
              [options]="deskTypeOptions"
              optionLabel="label"
              optionValue="value"
              placeholder="Sélectionner"
              styleClass="w-full"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-sm font-medium text-gray-700">
              Type de demande <span class="text-red-500">*</span>
            </label>
            <p-dropdown
              formControlName="requestType"
              [options]="requestTypeOptions"
              optionLabel="label"
              optionValue="value"
              placeholder="Sélectionner"
              styleClass="w-full"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-sm font-medium text-gray-700">
              Nom du demandeur <span class="text-red-500">*</span>
            </label>
            <input pInputText formControlName="requestorName" placeholder="Nom complet" class="w-full" />
            @if (createForm.get('requestorName')?.invalid && createForm.get('requestorName')?.touched) {
              <span class="text-xs text-red-500">Ce champ est obligatoire.</span>
            }
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-sm font-medium text-gray-700">
              Email demandeur <span class="text-red-500">*</span>
            </label>
            <input pInputText formControlName="requestorEmail" type="email" placeholder="email@domaine.com" class="w-full" />
            @if (createForm.get('requestorEmail')?.invalid && createForm.get('requestorEmail')?.touched) {
              <span class="text-xs text-red-500">Email invalide.</span>
            }
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-sm font-medium text-gray-700">Organisation</label>
            <input pInputText formControlName="requestorOrganization" placeholder="Service / Institution" class="w-full" />
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-sm font-medium text-gray-700">Notes</label>
            <textarea pTextarea formControlName="notes" rows="3" placeholder="Informations complémentaires..." class="w-full"></textarea>
          </div>

        </form>

        <ng-template pTemplate="footer">
          <div class="flex justify-end gap-2">
            <p-button label="Annuler" severity="secondary" (onClick)="closeCreateDialog()" />
            <p-button
              label="Créer la demande"
              icon="pi pi-check"
              [loading]="isSubmitting()"
              [disabled]="createForm.invalid"
              (onClick)="submitCreate()"
            />
          </div>
        </ng-template>
      </p-dialog>

      <!-- Dialog : Assignation -->
      <p-dialog
        header="Assigner la demande"
        [(visible)]="showAssignDialog"
        [modal]="true"
        [style]="{ width: '420px' }"
        [draggable]="false"
      >
        <form [formGroup]="assignForm" class="space-y-4 pt-2">

          <div class="flex flex-col gap-1">
            <label class="text-sm font-medium text-gray-700">
              Assigner à <span class="text-red-500">*</span>
            </label>
            <input pInputText formControlName="assignedTo" placeholder="Nom de l'agent CTC" class="w-full" />
            @if (assignForm.get('assignedTo')?.invalid && assignForm.get('assignedTo')?.touched) {
              <span class="text-xs text-red-500">Ce champ est obligatoire.</span>
            }
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-sm font-medium text-gray-700">
              Priorité <span class="text-red-500">*</span>
            </label>
            <p-dropdown
              formControlName="priority"
              [options]="priorityOptions"
              optionLabel="label"
              optionValue="value"
              placeholder="Sélectionner la priorité"
              styleClass="w-full"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-sm font-medium text-gray-700">Deadline</label>
            <p-calendar
              formControlName="deadline"
              dateFormat="dd/mm/yy"
              [showIcon]="true"
              styleClass="w-full"
            />
          </div>

        </form>

        <ng-template pTemplate="footer">
          <div class="flex justify-end gap-2">
            <p-button label="Annuler" severity="secondary" (onClick)="closeAssignDialog()" />
            <p-button
              label="Assigner"
              icon="pi pi-check"
              [loading]="isSubmitting()"
              [disabled]="assignForm.invalid"
              (onClick)="submitAssign()"
            />
          </div>
        </ng-template>
      </p-dialog>

    </div>
  `,
})
export class DeskRequestListComponent implements OnInit {

  private readonly ctcService = inject(CtcService);
  private readonly fb = inject(FormBuilder);

  /** Liste complète des demandes guichet. */
  protected readonly requests = signal<TrialDeskRequest[]>([]);

  /** Indicateur de chargement. */
  protected readonly isLoading = signal(false);

  /** Indicateur de soumission d'un formulaire. */
  protected readonly isSubmitting = signal(false);

  /** Visibilité du dialog de création. */
  protected showCreateDialog = false;

  /** Visibilité du dialog d'assignation. */
  protected showAssignDialog = false;

  /** Identifiant de la demande en cours d'assignation. */
  private selectedRequestId = signal<string | null>(null);

  // Options de dropdowns
  protected readonly deskTypeOptions = DESK_TYPE_OPTIONS;
  protected readonly requestTypeOptions = REQUEST_TYPE_OPTIONS;
  protected readonly priorityOptions = PRIORITY_OPTIONS;

  /** Demandes en statut PENDING. */
  protected readonly pendingRequests = computed(() =>
    this.requests().filter(r => r.status === RequestStatus.PENDING),
  );

  /** Demandes en statut ASSIGNED ou IN_PROGRESS. */
  protected readonly assignedRequests = computed(() =>
    this.requests().filter(r => r.status === RequestStatus.ASSIGNED || r.status === RequestStatus.IN_PROGRESS),
  );

  /** Demandes en statut COMPLETED ou REJECTED. */
  protected readonly completedRequests = computed(() =>
    this.requests().filter(r => r.status === RequestStatus.COMPLETED || r.status === RequestStatus.REJECTED),
  );

  /** Formulaire de création d'une demande guichet. */
  protected createForm = this.fb.group({
    studyId:               ['', Validators.required],
    deskType:              [null, Validators.required],
    requestType:           [null, Validators.required],
    requestorName:         ['', Validators.required],
    requestorEmail:        ['', [Validators.required, Validators.email]],
    requestorOrganization: [''],
    notes:                 [''],
  });

  /** Formulaire d'assignation d'une demande guichet. */
  protected assignForm = this.fb.group({
    assignedTo: ['', Validators.required],
    priority:   [null, Validators.required],
    deadline:   [null],
  });

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadRequests();
  }

  /**
   * Charge la liste des demandes guichet depuis l'API.
   */
  protected loadRequests(): void {
    this.isLoading.set(true);
    this.ctcService.getDeskRequests().subscribe({
      next: (data) => {
        this.requests.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement demandes guichet', err);
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Ouvre le dialog de création de demande.
   */
  protected openCreateDialog(): void {
    this.createForm.reset();
    this.showCreateDialog = true;
  }

  /**
   * Ferme le dialog de création.
   */
  protected closeCreateDialog(): void {
    this.showCreateDialog = false;
  }

  /**
   * Ouvre le dialog d'assignation pour la demande fournie.
   *
   * @param req demande guichet à assigner
   */
  protected openAssignDialog(req: TrialDeskRequest): void {
    this.selectedRequestId.set(req.id);
    this.assignForm.reset();
    this.showAssignDialog = true;
  }

  /**
   * Ferme le dialog d'assignation.
   */
  protected closeAssignDialog(): void {
    this.showAssignDialog = false;
    this.selectedRequestId.set(null);
  }

  /**
   * Soumet la création d'une nouvelle demande guichet.
   */
  protected submitCreate(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }
    this.isSubmitting.set(true);
    this.ctcService.createDeskRequest(this.createForm.value as Partial<TrialDeskRequest>).subscribe({
      next: (created) => {
        this.requests.update(list => [created, ...list]);
        this.showCreateDialog = false;
        this.isSubmitting.set(false);
      },
      error: (err) => {
        console.error('Erreur création demande guichet', err);
        this.isSubmitting.set(false);
      },
    });
  }

  /**
   * Soumet l'assignation d'une demande guichet.
   */
  protected submitAssign(): void {
    if (this.assignForm.invalid) {
      this.assignForm.markAllAsTouched();
      return;
    }
    const id = this.selectedRequestId();
    if (!id) return;

    const raw = this.assignForm.value;
    const deadline = raw.deadline
      ? this.formatDate(raw.deadline as unknown as Date)
      : undefined;

    this.isSubmitting.set(true);
    this.ctcService.assignDeskRequest(id, {
      assignedTo: raw.assignedTo!,
      priority: raw.priority!,
      deadline,
    }).subscribe({
      next: (updated) => {
        this.requests.update(list => list.map(r => r.id === updated.id ? updated : r));
        this.showAssignDialog = false;
        this.isSubmitting.set(false);
      },
      error: (err) => {
        console.error('Erreur assignation demande guichet', err);
        this.isSubmitting.set(false);
      },
    });
  }

  /**
   * Retourne la sévérité PrimeNG Tag pour le statut d'une demande.
   *
   * @param req demande guichet
   * @returns sévérité PrimeNG
   */
  protected getStatusSeverity(req: TrialDeskRequest): 'success' | 'info' | 'secondary' | 'contrast' | 'warning' | 'danger' | undefined {
    return REQUEST_STATUS_SEVERITY[req.status] ?? 'info';
  }

  /**
   * Retourne la sévérité PrimeNG Tag pour la priorité d'une demande.
   *
   * @param req demande guichet
   * @returns sévérité PrimeNG
   */
  protected getPrioritySeverity(req: TrialDeskRequest): 'success' | 'info' | 'secondary' | 'contrast' | 'warning' | 'danger' | undefined {
    return PRIORITY_SEVERITY[req.priority] ?? 'info';
  }

  /**
   * Formate un objet Date en chaîne ISO 8601 (yyyy-MM-dd).
   *
   * @param date valeur issue du calendrier PrimeNG
   * @returns chaîne ISO 8601
   */
  private formatDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
