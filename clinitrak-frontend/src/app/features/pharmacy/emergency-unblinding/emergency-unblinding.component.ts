import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, SlicePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsModal, GdsTextarea, GdsToastService,
} from '@gilmotech/design-system';
import { GtAlert, GtPageHeader } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { PharmacyService } from '../../../core/services/pharmacy.service';
import { EmergencyUnblinding } from '../../../core/models/pharmacy.model';

/**
 * Composant de gestion des levées d'aveugle d'urgence.
 *
 * <p>Affiche l'historique des levées d'aveugle enregistrées et propose un dialog
 * en deux étapes pour soumettre une nouvelle demande :
 * <ol>
 *   <li>Saisie des informations (étude, patient, demandeur, raison médicale)</li>
 *   <li>Confirmation avec avertissement de caractère irréversible (case à cocher
 *       explicite, la modale étant persistante : ni le voile ni Échap ne la ferment)</li>
 * </ol>
 *
 * <p>Après soumission réussie, le traitement révélé est affiché si présent dans
 * la réponse de l'API.
 *
 * @remarks Action irréversible enregistrée dans l'audit trail réglementaire.
 */
@Component({
  selector: 'app-emergency-unblinding',
  standalone: true,
  imports: [
    DatePipe,
    SlicePipe,
    FormsModule,
    GdsButton,
    GdsCard,
    GdsCheckbox,
    GdsIcon,
    GdsInput,
    GdsModal,
    GdsTable,
    GdsTableCell,
    GdsTextarea,
    GtAlert,
    GtPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Levées d'aveugle d'urgence" subtitle="Actions irréversibles enregistrées dans l'audit réglementaire">
        <gds-button variant="danger" (click)="openDialog()">
          <gds-icon gdsIconLeading name="lock" [size]="18" />
          Nouvelle levée d'aveugle
        </gds-button>
      </gt-page-header>

      <gt-alert variant="warning" heading="Geste critique">
        Une levée d'aveugle ne peut pas être annulée : elle est tracée définitivement dans l'audit trail réglementaire.
      </gt-alert>

      <!-- Traitement révélé (après soumission) -->
      @if (revealedTreatment(); as treatment) {
        <gt-alert variant="info" heading="Traitement révélé">
          <span class="text-lg font-bold">{{ treatment }}</span>
        </gt-alert>
      }

      <!-- Historique des levées -->
      <gds-card variant="outlined" padding="p-0">
        <div class="px-5 pt-5 pb-3">
          <h2 class="m-0 text-lg font-semibold text-ink">Historique des levées d'aveugle</h2>
        </div>
        <gds-table
          [value]="unblindingHistory()"
          [columns]="columns"
          [loading]="isLoading()"
          dataKey="id"
          paginator
          [rows]="10"
          [rowsPerPageOptions]="[10, 20, 50]"
          size="sm"
          ariaLabel="Historique des levées d'aveugle"
          emptyMessage="Aucune levée d'aveugle enregistrée."
          rowsPerPageLabel="Lignes par page"
          paginationLabel="Pagination"
          firstPageLabel="Première page"
          previousPageLabel="Page précédente"
          nextPageLabel="Page suivante"
          lastPageLabel="Dernière page"
          pageLinkLabel="Page {page}"
          currentPageReportTemplate="{first} – {last} sur {totalRecords}"
        >
          <ng-template gdsCell="studyId" let-row="row">
            <span class="font-mono text-xs text-ink-soft">{{ row.studyId | slice:0:8 }}…</span>
          </ng-template>
          <ng-template gdsCell="patientCode" let-row="row">
            <span class="font-semibold text-ink">{{ row.patientCode }}</span>
          </ng-template>
          <ng-template gdsCell="requestedBy" let-row="row">
            <span class="text-xs text-ink-soft">{{ row.requestedBy }}</span>
          </ng-template>
          <ng-template gdsCell="reason" let-row="row">
            <span class="block max-w-xs truncate text-xs text-ink" [title]="row.reason">{{ row.reason }}</span>
          </ng-template>
          <ng-template gdsCell="requestDate" let-row="row">
            <span class="text-xs">{{ row.requestDate | date:'dd/MM/yyyy HH:mm' }}</span>
          </ng-template>
          <ng-template gdsCell="treatment" let-row="row">
            @if (row.treatment) {
              <span class="text-sm font-bold text-brand-700">{{ row.treatment }}</span>
            } @else {
              <span class="text-xs text-ink-faint">—</span>
            }
          </ng-template>
        </gds-table>
      </gds-card>

    </div>

    <!-- Modale de demande : persistante, la décision est ce que la page attend -->
    <gds-modal
      [open]="showDialog()"
      heading="Levée d'aveugle d'urgence"
      size="md"
      persistent
      closeLabel="Annuler la demande"
      (dismiss)="closeDialog()"
    >
      @if (!showConfirmStep()) {
        <!-- Étape 1 : formulaire -->
        <div class="flex flex-col gap-4">
          <gds-input
            label="ID Étude"
            required
            placeholder="UUID de l'étude"
            [ngModel]="studyId()"
            (ngModelChange)="studyId.set($event ?? '')"
          />
          <gds-input
            label="Code patient"
            required
            placeholder="Ex : PAT-001"
            [ngModel]="patientCode()"
            (ngModelChange)="patientCode.set($event ?? '')"
          />
          <gds-input
            label="Demandeur"
            required
            placeholder="Nom du médecin responsable"
            [ngModel]="requestedBy()"
            (ngModelChange)="requestedBy.set($event ?? '')"
          />
          <gds-textarea
            label="Raison médicale"
            required
            [rows]="3"
            placeholder="Situation d'urgence médicale justifiant la levée…"
            [ngModel]="reason()"
            (ngModelChange)="reason.set($event ?? '')"
          />
        </div>
      } @else {
        <!-- Étape 2 : confirmation explicite -->
        <div class="flex flex-col gap-4">
          <gt-alert variant="danger" heading="Attention — action irréversible">
            Cette levée d'aveugle pour le patient
            <strong>{{ patientCode() }}</strong>
            (étude <span class="font-mono text-xs">{{ studyId() | slice:0:8 }}…</span>)
            sera enregistrée définitivement dans l'audit trail réglementaire.
          </gt-alert>

          <!-- Récapitulatif -->
          <div class="flex flex-col gap-1 rounded-control bg-muted p-3 text-sm text-ink">
            <p class="m-0"><span class="text-ink-soft">Demandeur :&nbsp;</span><strong>{{ requestedBy() }}</strong></p>
            <p class="m-0"><span class="text-ink-soft">Raison :</span> {{ reason() }}</p>
          </div>

          <gds-checkbox
            label="Je confirme que cette levée d'aveugle est médicalement justifiée et irréversible."
            [ngModel]="acknowledged()"
            (ngModelChange)="acknowledged.set(!!$event)"
          />
        </div>
      }
      @if (!showConfirmStep()) {
        <div gdsFooter class="flex justify-end gap-2">
          <gds-button variant="ghost" (click)="closeDialog()">Annuler</gds-button>
          <gds-button [disabled]="!canProceed()" (click)="showConfirmStep.set(true)">
            Suivant
            <gds-icon gdsIconTrailing name="arrow-right" [size]="18" />
          </gds-button>
        </div>
      } @else {
        <div gdsFooter class="flex justify-end gap-2">
          <gds-button variant="ghost" (click)="showConfirmStep.set(false)">Retour</gds-button>
          <gds-button variant="danger" [disabled]="!acknowledged()" [loading]="isSubmitting()" (click)="submit()">
            <gds-icon gdsIconLeading name="lock" [size]="18" />
            Confirmer la levée
          </gds-button>
        </div>
      }
    </gds-modal>
  `,
})
export class EmergencyUnblindingComponent implements OnInit {

  private readonly pharmacyService = inject(PharmacyService);

  /** Indicateur de chargement de l'historique. */
  protected readonly isLoading = signal(false);

  /** Historique des levées d'aveugle. */
  protected readonly unblindingHistory = signal<EmergencyUnblinding[]>([]);

  /** Visibilité de la modale. */
  protected readonly showDialog = signal(false);

  /** Case de confirmation explicite cochée (étape 2). */
  protected readonly acknowledged = signal(false);

  private readonly toast = inject(GdsToastService);

  /** Colonnes du tableau d'historique. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'studyId',     header: 'Étude' },
    { field: 'patientCode', header: 'Patient' },
    { field: 'requestedBy', header: 'Demandeur' },
    { field: 'reason',      header: 'Raison' },
    { field: 'requestDate', header: 'Date' },
    { field: 'treatment',   header: 'Traitement' },
  ];

  /** Indicateur de l'étape de confirmation. */
  protected readonly showConfirmStep = signal(false);

  /** Traitement révélé après soumission réussie. */
  protected readonly revealedTreatment = signal<string | null>(null);

  /** Indicateur de soumission en cours. */
  protected readonly isSubmitting = signal(false);

  // Champs du formulaire (signaux)
  /** ID de l'étude saisi dans le formulaire. */
  protected readonly studyId = signal('');
  /** Code patient saisi dans le formulaire. */
  protected readonly patientCode = signal('');
  /** Demandeur saisi dans le formulaire. */
  protected readonly requestedBy = signal('');
  /** Raison médicale saisie dans le formulaire. */
  protected readonly reason = signal('');

  /**
   * Indique si tous les champs obligatoires sont remplis pour passer à l'étape de confirmation.
   */
  protected readonly canProceed = computed(() =>
    this.studyId().trim().length > 0 &&
    this.patientCode().trim().length > 0 &&
    this.requestedBy().trim().length > 0 &&
    this.reason().trim().length > 5,
  );

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadHistory();
  }

  /**
   * Initialise l'historique des levées d'aveugle.
   *
   * <p>L'historique est alimenté au fil des soumissions durant la session courante.
   * Une API GET dédiée pourrait être ajoutée côté pharmacy-service pour la persistance.
   */
  private loadHistory(): void {
    // L'historique est géré localement via le signal unblindingHistory.
    // Les nouvelles soumissions sont ajoutées en tête de liste lors de submit().
    this.isLoading.set(false);
  }

  /**
   * Ouvre la modale de demande de levée d'aveugle.
   */
  protected openDialog(): void {
    this.showDialog.set(true);
  }

  /**
   * Ferme la modale sans rien envoyer et remet les champs à zéro.
   */
  protected closeDialog(): void {
    this.showDialog.set(false);
    this.resetDialog();
  }

  /**
   * Remet à zéro les champs de la modale.
   */
  protected resetDialog(): void {
    this.showConfirmStep.set(false);
    this.acknowledged.set(false);
    this.studyId.set('');
    this.patientCode.set('');
    this.requestedBy.set('');
    this.reason.set('');
  }

  /**
   * Soumet la demande de levée d'aveugle à l'API.
   *
   * <p>En cas de succès, affiche le traitement révélé si disponible
   * et ajoute la levée à l'historique local.
   */
  protected submit(): void {
    if (!this.canProceed() || !this.acknowledged()) return;
    this.isSubmitting.set(true);

    const payload: Record<string, unknown> = {
      studyId:     this.studyId(),
      patientCode: this.patientCode(),
      requestedBy: this.requestedBy(),
      reason:      this.reason(),
    };

    this.pharmacyService.requestEmergencyUnblinding(payload).subscribe({
      next: result => {
        this.isSubmitting.set(false);
        this.showDialog.set(false);
        if (result.treatment) {
          this.revealedTreatment.set(result.treatment);
        }
        this.unblindingHistory.update(list => [result, ...list]);
        this.resetDialog();
        this.toast.success('Levée d\'aveugle enregistrée.');
      },
      error: err => {
        console.error('Erreur levée d\'aveugle', err);
        this.toast.error('Impossible d\'enregistrer la levée d\'aveugle.');
        this.isSubmitting.set(false);
      },
    });
  }
}
