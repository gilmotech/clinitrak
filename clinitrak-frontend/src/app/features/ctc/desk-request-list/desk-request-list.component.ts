import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, NgTemplateOutlet, SlicePipe } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import {
  GdsBadge, GdsButton, GdsIcon, GdsInput, GdsModal, GdsSelect, GdsTextarea,
} from '@gilmotech/design-system';
import { GtPageHeader, GtSpinner } from '@gilmotech/design-system/app';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { CtcService } from '../../../core/services/ctc.service';
import {
  BadgeSeverity,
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
    DatePipe,
    NgTemplateOutlet,
    SlicePipe,
    ReactiveFormsModule,
    GdsBadge,
    GdsButton,
    GdsDatePicker,
    GdsIcon,
    GdsInput,
    GdsModal,
    GdsSelect,
    GdsTextarea,
    GtPageHeader,
    GtSpinner,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Guichet CTC" [subtitle]="requests().length + ' demande(s) au total'">
        <gds-button (click)="openCreateDialog()">
          <gds-icon gdsIconLeading name="plus" [size]="18" />
          Nouvelle demande
        </gds-button>
      </gt-page-header>

      @if (isLoading()) {
        <div class="flex justify-center py-12">
          <gt-spinner [size]="40" label="Chargement des demandes" />
        </div>
      }

      <!-- Vue Kanban -->
      @if (!isLoading()) {
        <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">

          <section class="flex flex-col gap-3" aria-label="En attente">
            <div class="flex items-center gap-2 px-1">
              <span class="size-3 rounded-full bg-accent-amber" aria-hidden="true"></span>
              <h2 class="text-base font-semibold text-ink">En attente</h2>
              <gds-badge class="ml-auto" variant="neutral" size="sm">{{ pendingRequests().length }}</gds-badge>
            </div>
            @for (req of pendingRequests(); track req.id) {
              <div class="rounded-card border border-border bg-surface p-4 transition-colors hover:border-accent-amber">
                <ng-container *ngTemplateOutlet="requestCard; context: { $implicit: req }"></ng-container>
                <div class="mt-3 flex gap-2 border-t border-border pt-3">
                  <gds-button variant="secondary" size="sm" class="flex-1" (click)="openAssignDialog(req)">
                    <gds-icon gdsIconLeading name="user-plus" [size]="16" />
                    Assigner
                  </gds-button>
                </div>
              </div>
            }
            @if (pendingRequests().length === 0) {
              <div class="flex flex-col items-center gap-1 rounded-card border border-dashed border-border bg-muted py-8 text-center text-ink-faint">
                <gds-icon name="inbox" [size]="24" />
                <p class="text-sm">Aucune demande en attente</p>
              </div>
            }
          </section>

          <section class="flex flex-col gap-3" aria-label="En cours">
            <div class="flex items-center gap-2 px-1">
              <span class="size-3 rounded-full bg-accent-blue" aria-hidden="true"></span>
              <h2 class="text-base font-semibold text-ink">En cours</h2>
              <gds-badge class="ml-auto" variant="neutral" size="sm">{{ assignedRequests().length }}</gds-badge>
            </div>
            @for (req of assignedRequests(); track req.id) {
              <div class="rounded-card border border-border bg-surface p-4 transition-colors hover:border-accent-blue">
                <ng-container *ngTemplateOutlet="requestCard; context: { $implicit: req }"></ng-container>
                @if (req.assignedTo) {
                  <div class="mt-2 flex items-center gap-1 text-xs text-ink-soft">
                    <gds-icon name="user" [size]="14" />
                    <span>{{ req.assignedTo }}</span>
                  </div>
                }
              </div>
            }
            @if (assignedRequests().length === 0) {
              <div class="flex flex-col items-center gap-1 rounded-card border border-dashed border-border bg-muted py-8 text-center text-ink-faint">
                <gds-icon name="clock" [size]="24" />
                <p class="text-sm">Aucune demande en cours</p>
              </div>
            }
          </section>

          <section class="flex flex-col gap-3" aria-label="Terminées / Rejetées">
            <div class="flex items-center gap-2 px-1">
              <span class="size-3 rounded-full bg-ink-faint" aria-hidden="true"></span>
              <h2 class="text-base font-semibold text-ink">Terminées / Rejetées</h2>
              <gds-badge class="ml-auto" variant="neutral" size="sm">{{ completedRequests().length }}</gds-badge>
            </div>
            @for (req of completedRequests(); track req.id) {
              <div class="rounded-card border border-border bg-surface p-4 opacity-80">
                <ng-container *ngTemplateOutlet="requestCard; context: { $implicit: req }"></ng-container>
              </div>
            }
            @if (completedRequests().length === 0) {
              <div class="flex flex-col items-center gap-1 rounded-card border border-dashed border-border bg-muted py-8 text-center text-ink-faint">
                <gds-icon name="check-circle" [size]="24" />
                <p class="text-sm">Aucune demande terminée</p>
              </div>
            }
          </section>

        </div>
      }

      <!-- Template carte Kanban -->
      <ng-template #requestCard let-req>
        <div class="mb-2 flex items-start justify-between gap-2">
          <div>
            <p class="text-sm font-semibold text-ink">{{ req.requestTypeLabel }}</p>
            <p class="mt-0.5 font-mono text-xs text-ink-soft">{{ req.studyId | slice:0:8 }}...</p>
          </div>
          <gds-badge [variant]="getPrioritySeverity(req)" size="sm">{{ req.priorityLabel }}</gds-badge>
        </div>
        <p class="mb-2 text-xs text-ink-soft">{{ req.requestorName }}</p>
        <div class="flex items-center justify-between">
          <gds-badge [variant]="getStatusSeverity(req)" size="sm">{{ req.statusLabel }}</gds-badge>
          @if (req.deadline) {
            <span class="text-xs text-ink-faint">{{ req.deadline | date:'dd/MM/yy' }}</span>
          }
        </div>
      </ng-template>

      <!-- Modale : création d'une demande guichet -->
      <gds-modal
        [open]="showCreateDialog"
        heading="Nouvelle demande guichet"
        closeLabel="Fermer"
        (dismiss)="closeCreateDialog()"
      >
        <form [formGroup]="createForm" class="flex flex-col gap-4" (ngSubmit)="submitCreate()" id="desk-create-form">
          <gds-input
            label="ID Étude"
            formControlName="studyId"
            placeholder="UUID de l'étude"
            required
            [error]="createForm.get('studyId')?.invalid && createForm.get('studyId')?.touched ? 'Ce champ est obligatoire.' : ''"
          />
          <gds-select
            label="Type de guichet"
            formControlName="deskType"
            [options]="deskTypeOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner"
          />
          <gds-select
            label="Type de demande"
            formControlName="requestType"
            [options]="requestTypeOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner"
          />
          <gds-input
            label="Nom du demandeur"
            formControlName="requestorName"
            placeholder="Nom complet"
            required
            [error]="createForm.get('requestorName')?.invalid && createForm.get('requestorName')?.touched ? 'Ce champ est obligatoire.' : ''"
          />
          <gds-input
            label="Email demandeur"
            type="email"
            formControlName="requestorEmail"
            placeholder="email@domaine.com"
            required
            [error]="createForm.get('requestorEmail')?.invalid && createForm.get('requestorEmail')?.touched ? 'Email invalide.' : ''"
          />
          <gds-input label="Organisation" formControlName="requestorOrganization" placeholder="Service / Institution" />
          <gds-textarea label="Notes" formControlName="notes" [rows]="3" placeholder="Informations complémentaires..." />
        </form>

        <div gdsFooter class="flex justify-end gap-2">
          <gds-button variant="secondary" (click)="closeCreateDialog()">Annuler</gds-button>
          <gds-button [loading]="isSubmitting()" [disabled]="createForm.invalid" (click)="submitCreate()">
            <gds-icon gdsIconLeading name="check" [size]="18" />
            Créer la demande
          </gds-button>
        </div>
      </gds-modal>

      <!-- Modale : assignation -->
      <gds-modal
        [open]="showAssignDialog"
        heading="Assigner la demande"
        size="sm"
        closeLabel="Fermer"
        (dismiss)="closeAssignDialog()"
      >
        <form [formGroup]="assignForm" class="flex flex-col gap-4">
          <gds-input
            label="Assigner à"
            formControlName="assignedTo"
            placeholder="Nom de l'agent CTC"
            required
            [error]="assignForm.get('assignedTo')?.invalid && assignForm.get('assignedTo')?.touched ? 'Ce champ est obligatoire.' : ''"
          />
          <gds-select
            label="Priorité"
            formControlName="priority"
            [options]="priorityOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner la priorité"
          />
          <gds-date-picker
            label="Deadline"
            formControlName="deadline"
            locale="fr-BE"
            placeholder="jj/mm/aaaa"
            clearLabel="Effacer la date"
            openCalendarLabel="Ouvrir le calendrier"
            closeCalendarLabel="Fermer le calendrier"
            panelLabel="Choisir une date"
            calendarLabel="Calendrier"
            previousLabel="Précédent"
            nextLabel="Suivant"
            todayActionLabel="Aujourd'hui"
            clearActionLabel="Effacer"
          />
        </form>

        <div gdsFooter class="flex justify-end gap-2">
          <gds-button variant="secondary" (click)="closeAssignDialog()">Annuler</gds-button>
          <gds-button [loading]="isSubmitting()" [disabled]="assignForm.invalid" (click)="submitAssign()">
            <gds-icon gdsIconLeading name="check" [size]="18" />
            Assigner
          </gds-button>
        </div>
      </gds-modal>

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
   * Retourne la variante de badge pour le statut d'une demande.
   *
   * @param req demande guichet
   * @returns variante de badge
   */
  protected getStatusSeverity(req: TrialDeskRequest): BadgeSeverity {
    return REQUEST_STATUS_SEVERITY[req.status] ?? 'info';
  }

  /**
   * Retourne la variante de badge pour la priorité d'une demande.
   *
   * @param req demande guichet
   * @returns variante de badge
   */
  protected getPrioritySeverity(req: TrialDeskRequest): BadgeSeverity {
    return PRIORITY_SEVERITY[req.priority] ?? 'info';
  }

  /**
   * Formate un objet Date en chaîne ISO 8601 (yyyy-MM-dd).
   *
   * @param date valeur issue du sélecteur de date
   * @returns chaîne ISO 8601
   */
  private formatDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
