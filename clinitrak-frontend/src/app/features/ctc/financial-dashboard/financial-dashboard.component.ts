import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, DecimalPipe, SlicePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import {
  GdsBadge, GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber, GdsModal, GdsSelect,
} from '@gilmotech/design-system';
import { GdsBarChart, GdsChartSeries, GdsDonutChart, GdsKpi } from '@gilmotech/design-system/charts';
import { GtPageHeader, GtSpinner } from '@gilmotech/design-system/app';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { CtcService } from '../../../core/services/ctc.service';
import {
  BadgeSeverity,
  CONTRACT_STATUS_SEVERITY,
  CONTRACT_TYPE_OPTIONS,
  ContractStatus,
  ContractType,
  Currency,
  FinancialContract,
} from '../../../core/models/ctc.model';
import { SystemRole } from '../../../core/models/user.model';
import { hasAnyRole } from '../../../core/store/auth.store';

/** Options devise. */
const CURRENCY_OPTIONS = [
  { label: 'EUR (€)', value: Currency.EUR },
  { label: 'USD ($)', value: Currency.USD },
  { label: 'GBP (£)', value: Currency.GBP },
];

/**
 * Composant tableau de bord financier CTC.
 *
 * <p>Présente trois KPI cards (nombre total de contrats, montant total en EUR,
 * contrats actifs), deux graphiques gds charts (anneau répartition par statut, barres
 * montants par type) et un tableau complet des contrats.
 *
 * <p>Les données des charts sont calculées via des {@link computed} réactifs
 * depuis la liste des contrats.
 */
@Component({
  selector: 'app-financial-dashboard',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    SlicePipe,
    ReactiveFormsModule,
    GdsBadge,
    GdsBarChart,
    GdsButton,
    GdsCard,
    GdsDatePicker,
    GdsDonutChart,
    GdsIcon,
    GdsInput,
    GdsInputNumber,
    GdsKpi,
    GdsModal,
    GdsSelect,
    GdsTable,
    GdsTableCell,
    GtPageHeader,
    GtSpinner,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Contrats financiers" subtitle="Gestion des conventions et contrats d'études">
        <gds-button (click)="openCreateDialog()">
          <gds-icon gdsIconLeading name="plus" [size]="18" />
          Nouveau contrat
        </gds-button>
      </gt-page-header>

      @if (isLoading()) {
        <div class="flex justify-center py-12">
          <gt-spinner [size]="40" label="Chargement des contrats" />
        </div>
      }

      @if (!isLoading()) {

        <!-- Indicateurs -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <gds-kpi label="Total contrats" icon="file-text" [value]="contracts().length" />
          <gds-kpi
            label="Montant total (EUR)"
            icon="credit-card"
            locale="fr-FR"
            [value]="totalAmount()"
            [valueFormat]="eurFormat"
          />
          <gds-kpi label="Contrats actifs" icon="check-circle" [value]="activeContractsCount()" />
        </div>

        <!-- Graphiques -->
        <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <gds-card variant="outlined">
            <h2 class="mb-4 text-lg font-semibold text-ink">Répartition par statut</h2>
            <gds-donut-chart
              [data]="statusData()"
              category="label"
              value="count"
              locale="fr-FR"
              centerLabel="Contrats"
              emptyText="Aucune donnée disponible"
              ariaLabel="Répartition des contrats par statut"
            />
          </gds-card>

          <gds-card variant="outlined">
            <h2 class="mb-4 text-lg font-semibold text-ink">Montants par type (EUR)</h2>
            <gds-bar-chart
              [data]="typeData()"
              x="label"
              [series]="barSeries"
              locale="fr-FR"
              [valueFormat]="eurFormat"
              [axisFormat]="eurFormat"
              legend="none"
              emptyText="Aucune donnée disponible"
              ariaLabel="Montants des contrats par type en euros"
            />
          </gds-card>
        </div>

        <!-- Tableau des contrats -->
        <gds-card variant="outlined" padding="p-0 overflow-x-auto">
          <gds-table
            [value]="contracts()"
            [columns]="columns"
            dataKey="id"
            paginator
            [rows]="10"
            [rowsPerPageOptions]="[10, 25, 50]"
            [sortable]="false"
            size="sm"
            ariaLabel="Contrats financiers"
            emptyMessage="Aucun contrat financier trouvé"
            rowsPerPageLabel="Lignes par page"
            paginationLabel="Pagination"
            firstPageLabel="Première page"
            previousPageLabel="Page précédente"
            nextPageLabel="Page suivante"
            lastPageLabel="Dernière page"
            pageLinkLabel="Page {page}"
            currentPageReportTemplate="{first} – {last} sur {totalRecords}"
          >
            <ng-template gdsCell="studyId" let-contract="row">
              <span class="font-mono text-xs text-ink-soft">{{ contract.studyId | slice:0:8 }}...</span>
            </ng-template>
            <ng-template gdsCell="contractDate" let-contract="row">
              {{ contract.contractDate | date:'dd/MM/yyyy' }}
            </ng-template>
            <ng-template gdsCell="amount" let-contract="row">
              <span class="font-semibold text-ink">{{ contract.amount | number:'1.2-2' }}</span>
            </ng-template>
            <ng-template gdsCell="currencyLabel" let-contract="row">
              <span class="text-ink-soft">{{ contract.currencyLabel }}</span>
            </ng-template>
            <ng-template gdsCell="statusLabel" let-contract="row">
              <gds-badge [variant]="getContractStatusSeverity(contract)">{{ contract.statusLabel }}</gds-badge>
            </ng-template>
            <ng-template gdsCell="actions" let-contract="row">
              @if (canActivate() && contract.status === 'DRAFT') {
                <gds-button size="sm" variant="secondary" (click)="askActivate(contract)">
                  <gds-icon gdsIconLeading name="play" [size]="16" />
                  Activer
                </gds-button>
              }
            </ng-template>
          </gds-table>
        </gds-card>

      }

      <!-- Modale : confirmation d'activation du contrat -->
      <gds-modal
        [open]="activateTarget() !== null"
        heading="Activer le contrat"
        closeLabel="Fermer"
        (dismiss)="cancelActivate()"
      >
        <p class="m-0 text-sm text-ink-soft">
          Activer ce contrat ? Le plan de facturation ne sera plus modifiable que par avenant,
          et les échéances pourront être facturées.
        </p>
        @if (activateError(); as err) {
          <p class="mt-3 text-sm text-accent-red" role="alert">{{ err }}</p>
        }
        <div gdsFooter class="flex justify-end gap-2">
          <gds-button variant="secondary" (click)="cancelActivate()">Annuler</gds-button>
          <gds-button [loading]="isActivating()" (click)="confirmActivate()">
            <gds-icon gdsIconLeading name="check" [size]="18" />
            Confirmer l'activation
          </gds-button>
        </div>
      </gds-modal>

      <!-- Modale : nouveau contrat -->
      <gds-modal
        [open]="showCreateDialog"
        heading="Nouveau contrat financier"
        closeLabel="Fermer"
        (dismiss)="closeCreateDialog()"
      >
        <form [formGroup]="createForm" class="flex flex-col gap-4">
          <gds-input
            label="ID Étude"
            formControlName="studyId"
            placeholder="UUID de l'étude"
            required
            [error]="createForm.get('studyId')?.invalid && createForm.get('studyId')?.touched ? 'Ce champ est obligatoire.' : ''"
          />
          <gds-select
            label="Type de contrat"
            formControlName="contractType"
            [options]="contractTypeOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner le type"
          />
          <gds-date-picker
            label="Date du contrat"
            formControlName="contractDate"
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
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <gds-input-number
              label="Montant"
              formControlName="amount"
              locale="fr-FR"
              [minFractionDigits]="2"
              [maxFractionDigits]="2"
              placeholder="0,00"
              required
            />
            <gds-select
              label="Devise"
              formControlName="currency"
              [options]="currencyOptions"
              optionLabel="label"
              optionValue="value"
              placeholder="Devise"
            />
          </div>
          <gds-input label="Conditions de paiement" formControlName="paymentTerms" placeholder="Ex : 30 jours fin de mois" />
        </form>

        <div gdsFooter class="flex justify-end gap-2">
          <gds-button variant="secondary" (click)="closeCreateDialog()">Annuler</gds-button>
          <gds-button [loading]="isSubmitting()" [disabled]="createForm.invalid" (click)="submitCreate()">
            <gds-icon gdsIconLeading name="check" [size]="18" />
            Créer le contrat
          </gds-button>
        </div>
      </gds-modal>

    </div>
  `,
})
export class FinancialDashboardComponent implements OnInit {

  private readonly ctcService = inject(CtcService);
  private readonly fb = inject(FormBuilder);

  /** Liste des contrats financiers. */
  protected readonly contracts = signal<FinancialContract[]>([]);

  /** Indicateur de chargement. */
  protected readonly isLoading = signal(false);

  /** Indicateur de soumission. */
  protected readonly isSubmitting = signal(false);

  /** Vrai si le rôle peut activer un contrat (le serveur reste juge). */
  protected readonly canActivate = hasAnyRole(SystemRole.CTC_MANAGER, SystemRole.CTC_COFI, SystemRole.CTC_COORDINATOR);

  /** Contrat en attente de confirmation d'activation. */
  protected readonly activateTarget = signal<FinancialContract | null>(null);

  /** Activation en cours. */
  protected readonly isActivating = signal(false);

  /** Message d'erreur du serveur (détail du ProblemDetail) lors de l'activation. */
  protected readonly activateError = signal<string | null>(null);

  /** Visibilité du dialog de création. */
  protected showCreateDialog = false;

  // Options de dropdowns
  protected readonly contractTypeOptions = CONTRACT_TYPE_OPTIONS;
  protected readonly currencyOptions = CURRENCY_OPTIONS;

  /** Montant total EUR (approximatif, sans conversion devises). */
  protected readonly totalAmount = computed(() =>
    this.contracts()
      .filter(c => c.currency === Currency.EUR)
      .reduce((sum, c) => sum + c.amount, 0),
  );

  /** Nombre de contrats actifs. */
  protected readonly activeContractsCount = computed(() =>
    this.contracts().filter(c => c.status === ContractStatus.ACTIVE).length,
  );

  /** Données de l'anneau (répartition par statut). */
  protected readonly statusData = computed(() => {
    const statusCounts: Record<string, number> = {};
    for (const c of this.contracts()) {
      statusCounts[c.statusLabel] = (statusCounts[c.statusLabel] ?? 0) + 1;
    }
    return Object.entries(statusCounts).map(([label, count]) => ({ label, count }));
  });

  /** Données du graphique en barres (montants par type de contrat, EUR). */
  protected readonly typeData = computed(() => {
    const typeTotals: Record<string, number> = {};
    for (const c of this.contracts()) {
      if (c.currency === Currency.EUR) {
        typeTotals[c.contractTypeLabel] = (typeTotals[c.contractTypeLabel] ?? 0) + c.amount;
      }
    }
    return Object.entries(typeTotals).map(([label, amount]) => ({ label, amount }));
  });

  /** Série du graphique en barres. */
  protected readonly barSeries: GdsChartSeries<{ label: string; amount: number }>[] = [
    { key: 'amount', label: 'Montant (EUR)' },
  ];

  /** Format monétaire (EUR) des graphiques. */
  protected readonly eurFormat: Intl.NumberFormatOptions = {
    style: 'currency', currency: 'EUR', maximumFractionDigits: 0,
  };

  /** Colonnes du tableau des contrats. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'studyId', header: 'Étude' },
    { field: 'contractTypeLabel', header: 'Type' },
    { field: 'contractDate', header: 'Date' },
    { field: 'amount', header: 'Montant', align: 'end' },
    { field: 'currencyLabel', header: 'Devise' },
    { field: 'statusLabel', header: 'Statut' },
    { field: 'actions', header: '', align: 'end' },
  ];

  /** Formulaire de création de contrat. */
  protected createForm = this.fb.group({
    studyId:      ['', Validators.required],
    contractType: [null, Validators.required],
    contractDate: [null, Validators.required],
    amount:       [null, Validators.required],
    currency:     [Currency.EUR, Validators.required],
    paymentTerms: [''],
  });

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadContracts();
  }

  /**
   * Charge la liste des contrats financiers depuis l'API.
   */
  protected loadContracts(): void {
    this.isLoading.set(true);
    this.ctcService.getFinancialContracts().subscribe({
      next: (data) => {
        this.contracts.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement contrats financiers', err);
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Ouvre le dialog de création de contrat.
   */
  protected openCreateDialog(): void {
    this.createForm.reset({ currency: Currency.EUR });
    this.showCreateDialog = true;
  }

  /**
   * Ouvre la confirmation d'activation d'un contrat en brouillon.
   *
   * @param contract contrat à activer
   */
  protected askActivate(contract: FinancialContract): void {
    this.activateError.set(null);
    this.activateTarget.set(contract);
  }

  /** Abandonne l'activation. */
  protected cancelActivate(): void {
    this.activateTarget.set(null);
    this.activateError.set(null);
  }

  /** Passe le contrat au statut ACTIVE ; en cas d'échec affiche le détail du ProblemDetail. */
  protected confirmActivate(): void {
    const contract = this.activateTarget();
    if (!contract) return;
    this.isActivating.set(true);
    this.activateError.set(null);
    this.ctcService.updateFinancialContractStatus(contract.id, ContractStatus.ACTIVE).subscribe({
      next: updated => {
        this.contracts.update(list => list.map(c => (c.id === updated.id ? updated : c)));
        this.isActivating.set(false);
        this.activateTarget.set(null);
      },
      error: (e: HttpErrorResponse) => {
        this.isActivating.set(false);
        this.activateError.set(e.error?.detail ?? e.error?.title ?? 'Activation impossible');
      },
    });
  }

  /**
   * Ferme le dialog de création.
   */
  protected closeCreateDialog(): void {
    this.showCreateDialog = false;
  }

  /**
   * Soumet la création d'un nouveau contrat financier.
   */
  protected submitCreate(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }
    const raw = this.createForm.value;
    const payload: Partial<FinancialContract> = {
      studyId:      raw.studyId!,
      contractType: (raw.contractType ?? '') as ContractType,
      contractDate: this.formatDate(raw.contractDate as unknown as Date),
      amount:       raw.amount!,
      currency:     raw.currency as Currency,
      paymentTerms: raw.paymentTerms || undefined,
    };
    this.isSubmitting.set(true);
    this.ctcService.createFinancialContract(payload).subscribe({
      next: (created) => {
        this.contracts.update(list => [created, ...list]);
        this.showCreateDialog = false;
        this.isSubmitting.set(false);
      },
      error: (err) => {
        console.error('Erreur création contrat financier', err);
        this.isSubmitting.set(false);
      },
    });
  }

  /**
   * Retourne la variante de badge pour le statut d'un contrat.
   *
   * @param contract contrat financier
   * @returns variante de badge
   */
  protected getContractStatusSeverity(contract: FinancialContract): BadgeSeverity {
    return CONTRACT_STATUS_SEVERITY[contract.status] ?? 'info';
  }

  /**
   * Formate un objet Date en chaîne ISO 8601.
   *
   * @param date valeur issue du sélecteur de date
   * @returns chaîne yyyy-MM-dd
   */
  private formatDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
