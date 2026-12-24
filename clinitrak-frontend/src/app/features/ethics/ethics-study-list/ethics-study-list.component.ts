import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, SlicePipe } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  GdsBadge, GdsBadgeVariant, GdsButton, GdsCard, GdsIcon, GdsModal, GdsSelect, GdsTextarea, GdsToastService,
} from '@gilmotech/design-system';
import { GtPageHeader, GtTooltip } from '@gilmotech/design-system/app';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { GdsTable, GdsTableCell, GdsTableColumn, GdsTableLazyEvent } from '@gilmotech/design-system/table';
import { EthicsService } from '../../../core/services/ethics.service';
import {
  DECISION_SEVERITY,
  REVIEW_DECISION_OPTIONS,
  DecisionUpdateRequest,
  EthicsReviewResponse,
  ReviewDecision,
} from '../../../core/models/ethics.model';

/**
 * Composant de liste des avis Comité d'Éthique.
 *
 * <p>Affiche un tableau paginé de tous les avis CE avec leurs statuts.
 * Permet de déclencher la mise à jour d'une décision via un dialog intégré.
 *
 * <p>Les données sont chargées via {@link EthicsService#getReviews}.
 * Les erreurs et confirmations sont notifiées via {@link GdsToastService}.
 */
@Component({
  selector: 'app-ethics-study-list',
  standalone: true,
  imports: [
    DatePipe,
    SlicePipe,
    ReactiveFormsModule,
    RouterLink,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsDatePicker,
    GdsIcon,
    GdsModal,
    GdsSelect,
    GdsTable,
    GdsTableCell,
    GdsTextarea,
    GtPageHeader,
    GtTooltip,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Avis Comité d'Éthique" [subtitle]="totalRecords() + ' avis trouvé(s)'">
        <a routerLink="/ethics/reviews/new" class="no-underline">
          <gds-button>
            <gds-icon gdsIconLeading name="plus" [size]="18" />
            Nouvel avis
          </gds-button>
        </a>
      </gt-page-header>

      <!-- Table des avis CE -->
      <gds-card variant="outlined" padding="p-0">
        <gds-table
          [value]="reviews()"
          [columns]="columns"
          lazy
          paginator
          [rows]="pageSize()"
          [totalRecords]="totalRecords()"
          [loading]="isLoading()"
          [rowsPerPageOptions]="[10, 20, 50]"
          [sortable]="false"
          dataKey="id"
          ariaLabel="Liste des avis du Comité d'Éthique"
          emptyMessage="Aucun avis CE trouvé."
          rowsPerPageLabel="Lignes par page"
          paginationLabel="Pagination"
          firstPageLabel="Première page"
          previousPageLabel="Page précédente"
          nextPageLabel="Page suivante"
          lastPageLabel="Dernière page"
          pageLinkLabel="Page {page}"
          currentPageReportTemplate="{first} – {last} sur {totalRecords}"
          (lazyLoad)="onLazyLoad($event)"
        >
          <ng-template gdsCell="ethicsNumber" let-row="row">
            <span class="font-mono text-brand-700 text-sm font-semibold whitespace-nowrap">{{ row.ethicsNumber }}</span>
          </ng-template>
          <ng-template gdsCell="studyId" let-row="row">
            <span class="font-mono text-ink-soft text-xs">{{ row.studyId | slice:0:8 }}...</span>
          </ng-template>
          <ng-template gdsCell="submissionDate" let-row="row">
            <span class="text-sm">{{ row.submissionDate | date:'dd/MM/yyyy' }}</span>
          </ng-template>
          <ng-template gdsCell="rapporteurName" let-row="row">
            <span class="text-sm text-ink-soft">{{ row.rapporteurName ?? '—' }}</span>
          </ng-template>
          <ng-template gdsCell="decision" let-row="row">
            <gds-badge [variant]="getDecisionVariant(row.decision)" dot>{{ row.decisionLabel }}</gds-badge>
          </ng-template>
          <ng-template gdsCell="actions" let-row="row">
            <div class="flex gap-1 justify-end">
              @if (row.decision === ReviewDecision.PENDING) {
                <gds-button
                  variant="ghost"
                  size="sm"
                  gtTooltip="Enregistrer la décision"
                  (click)="openDecisionDialog(row)"
                >
                  <gds-icon gdsIconLeading name="square-check" [size]="16" />
                  Décision
                </gds-button>
              }
              <a [routerLink]="['/ethics/reviews', row.id, 'decision']" class="no-underline">
                <gds-button variant="ghost" size="sm" iconOnly ariaLabel="Voir le détail" gtTooltip="Voir le détail">
                  <gds-icon name="eye" [size]="16" />
                </gds-button>
              </a>
            </div>
          </ng-template>
        </gds-table>
      </gds-card>

    </div>

    <!-- Dialog mise à jour de la décision -->
    <gds-modal
      [open]="showDecisionDialog()"
      heading="Enregistrer la décision CE"
      size="md"
      closeLabel="Fermer"
      (dismiss)="closeDecisionDialog()"
    >
      @if (decisionForm) {
        <form [formGroup]="decisionForm" (ngSubmit)="onDecisionSubmit()" class="flex flex-col gap-4">
          <gds-select
            label="Décision"
            required
            formControlName="decision"
            [options]="decisionOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner une décision"
            [error]="decisionForm.get('decision')?.invalid && decisionForm.get('decision')?.touched ? 'La décision est obligatoire.' : ''"
          />
          <gds-date-picker
            label="Date de décision"
            formControlName="decisionDate"
            locale="fr-BE"
            placeholder="JJ/MM/AAAA"
            [error]="decisionForm.get('decisionDate')?.invalid && decisionForm.get('decisionDate')?.touched ? 'La date de décision est obligatoire.' : ''"
          />
          <gds-date-picker label="Date de revue" formControlName="reviewDate" locale="fr-BE" placeholder="JJ/MM/AAAA" />
          <gds-date-picker label="Prochaine revue" formControlName="nextReviewDate" locale="fr-BE" placeholder="JJ/MM/AAAA" />
          <gds-textarea
            label="Commentaires"
            formControlName="comments"
            [rows]="3"
            placeholder="Observations, conditions d'approbation..."
          />
        </form>
      }

      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="closeDecisionDialog()">Annuler</gds-button>
        <gds-button [loading]="isSaving()" [disabled]="!!decisionForm?.invalid || isSaving()" (click)="onDecisionSubmit()">
          <gds-icon gdsIconLeading name="check" [size]="18" />
          Enregistrer
        </gds-button>
      </div>
    </gds-modal>
  `,
})
export class EthicsStudyListComponent implements OnInit {

  private readonly ethicsService = inject(EthicsService);
  private readonly fb = inject(FormBuilder);
  private readonly toasts = inject(GdsToastService);

  /** Expose l'enum ReviewDecision au template. */
  protected readonly ReviewDecision = ReviewDecision;
  /** Options du dropdown Décision. */
  protected readonly decisionOptions = REVIEW_DECISION_OPTIONS;

  // ─── État réactif ──────────────────────────────────────────
  /** Liste des avis CE de la page courante. */
  protected readonly reviews = signal<EthicsReviewResponse[]>([]);
  /** Nombre total d'avis correspondant aux critères. */
  protected readonly totalRecords = signal(0);
  /** Indicateur de chargement en cours. */
  protected readonly isLoading = signal(false);
  /** Indicateur de sauvegarde en cours. */
  protected readonly isSaving = signal(false);
  /** Page courante (0-based). */
  private readonly currentPage = signal(0);
  /** Nombre d'éléments par page. */
  protected readonly pageSize = signal(20);

  /** Visibilité du dialog de décision. */
  protected readonly showDecisionDialog = signal(false);
  /** Avis CE sélectionné pour la mise à jour de décision. */
  protected selectedReview: EthicsReviewResponse | null = null;
  /** Formulaire réactif de la décision. */
  protected decisionForm: FormGroup | null = null;

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadReviews();
  }

  /**
   * Charge la page d'avis CE depuis l'API.
   */
  protected loadReviews(): void {
    this.isLoading.set(true);
    this.ethicsService.getReviews(this.currentPage(), this.pageSize()).subscribe({
      next: (page) => {
        this.reviews.set(page.content);
        this.totalRecords.set(page.totalElements);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement avis CE', err);
        this.toasts.error('Impossible de charger les avis CE.');
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Ouvre le dialog de saisie de décision pour l'avis sélectionné.
   *
   * @param review l'avis CE à mettre à jour
   */
  protected openDecisionDialog(review: EthicsReviewResponse): void {
    this.selectedReview = review;
    this.decisionForm = this.fb.group({
      decision:      [null, Validators.required],
      decisionDate:  [null, Validators.required],
      reviewDate:    [null],
      nextReviewDate:[null],
      comments:      [''],
    });
    this.showDecisionDialog.set(true);
  }

  /** Ferme le dialog de décision et réinitialise l'état. */
  protected closeDecisionDialog(): void {
    this.showDecisionDialog.set(false);
    this.selectedReview = null;
    this.decisionForm = null;
  }

  /**
   * Soumet la mise à jour de la décision CE.
   * Ferme le dialog et recharge la liste en cas de succès.
   */
  protected onDecisionSubmit(): void {
    if (!this.decisionForm || this.decisionForm.invalid || !this.selectedReview) {
      this.decisionForm?.markAllAsTouched();
      return;
    }

    const raw = this.decisionForm.value;
    const request: DecisionUpdateRequest = {
      decision:      raw.decision,
      decisionDate:  this.formatDate(raw.decisionDate),
      reviewDate:    raw.reviewDate    ? this.formatDate(raw.reviewDate)     : undefined,
      nextReviewDate:raw.nextReviewDate ? this.formatDate(raw.nextReviewDate): undefined,
      comments:      raw.comments || undefined,
    };

    this.isSaving.set(true);
    this.ethicsService.updateDecision(this.selectedReview.id, request).subscribe({
      next: () => {
        this.toasts.success('Décision enregistrée.');
        this.isSaving.set(false);
        this.closeDecisionDialog();
        this.loadReviews();
      },
      error: (err) => {
        console.error('Erreur mise à jour décision', err);
        this.toasts.error('Impossible d\'enregistrer la décision.');
        this.isSaving.set(false);
      },
    });
  }

  /**
   * Gère les événements de chargement lazy de la table.
   *
   * @param event événement de chargement lazy de gds-table
   */
  protected onLazyLoad(event: GdsTableLazyEvent): void {
    const rows = event.rows || this.pageSize();
    const page = Math.floor(event.first / rows);
    this.currentPage.set(page);
    this.pageSize.set(rows);
    this.loadReviews();
  }

  /** Colonnes du tableau des avis CE. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'ethicsNumber', header: 'N° CE' },
    { field: 'studyId', header: 'ID Étude' },
    { field: 'reviewTypeLabel', header: 'Type' },
    { field: 'submissionDate', header: 'Date soumission' },
    { field: 'rapporteurName', header: 'Rapporteur' },
    { field: 'decision', header: 'Décision' },
    { field: 'actions', header: '', align: 'end' },
  ];

  /**
   * Retourne la variante de badge pour une décision CE donnée.
   *
   * @param decision clé de la décision
   * @returns variante de badge
   */
  protected getDecisionVariant(decision: string): GdsBadgeVariant {
    return DECISION_SEVERITY[decision] ?? 'info';
  }

  /**
   * Formate un objet Date (issu d'un gds-date-picker) en chaîne ISO 8601 (yyyy-MM-dd).
   *
   * @param date date issue du sélecteur de date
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
