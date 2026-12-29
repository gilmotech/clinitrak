import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, DecimalPipe, SlicePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import {
  GdsBadge, GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber, GdsModal, GdsSelect,
} from '@gilmotech/design-system';
import { GdsBarChart, GdsChartSeries, GdsDonutChart, GdsKpi } from '@gilmotech/design-system/charts';
import { GtAlert, GtPageHeader, GtSpinner } from '@gilmotech/design-system/app';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { CtcService } from '../../../core/services/ctc.service';
import { CustomValuesPanelComponent } from '../../../shared/components/custom-values-panel/custom-values-panel.component';
import {
  BadgeSeverity,
  CONTRACT_STATUS_SEVERITY,
  CONTRACT_TYPE_OPTIONS,
  ContractInstallment,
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
    FormsModule,
    ReactiveFormsModule,
    CustomValuesPanelComponent,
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
    GtAlert,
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
            <ng-template gdsCell="plan" let-contract="row">
              @if (contract.installments?.length) {
                <span class="text-xs text-ink-soft">{{ contract.installments.length }} échéance(s)</span>
              }
            </ng-template>
            <ng-template gdsCell="actions" let-contract="row">
              <div class="flex justify-end gap-1">
                <gds-button
                  size="sm" variant="ghost"
                  [disabled]="!canOpenPlan(contract)"
                  (click)="openPlan(contract)"
                >
                  <gds-icon gdsIconLeading name="calendar" [size]="16" />
                  {{ planButtonLabel(contract) }}
                </gds-button>
                @if (canActivate() && contract.status === 'DRAFT') {
                  <gds-button size="sm" variant="secondary" (click)="askActivate(contract)">
                    <gds-icon gdsIconLeading name="play" [size]="16" />
                    Activer
                  </gds-button>
                }
              </div>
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

      <!-- Modale : plan de facturation (échéancier) et avenant -->
      <gds-modal
        [open]="showPlanDialog()"
        heading="Plan de facturation"
        size="lg"
        closeLabel="Fermer"
        (dismiss)="showPlanDialog.set(false)"
      >
        @if (planContract(); as pc) {
          <div class="flex flex-col gap-3">
            <app-custom-values-panel objectType="CTC_CONTRACT" [objectId]="pc.id" [editable]="planEditable() || pc.status === 'ACTIVE'" />
            <p class="m-0 text-xs text-ink-soft">
              Le montant du contrat ({{ pc.amount | number:'1.2-2' }}) est le total HT à étaler : la somme des échéances doit lui être égale.
              Le plan sert à générer les brouillons de facture à chaque échéance.
              @if (planAmend()) {
                <b>Avenant :</b> les échéances déjà facturées ne peuvent plus changer de date ni de montant (le serveur le vérifie) ;
                les autres peuvent être modifiées, supprimées ou ajoutées. Les factures déjà créées ne sont pas modifiées.
              } @else if (!planEditable()) {
                Lecture seule : ce contrat n’est plus modifiable.
              }
            </p>
            @if (planAmend()) {
              <div class="grid grid-cols-3 gap-3">
                <gds-input class="col-span-2" label="Motif de l’avenant *" placeholder="Ex. : avenant n°1, prolongation de l’étude"
                           [ngModel]="planReason()" (ngModelChange)="planReason.set($event ?? '')" />
                <gds-input-number label="Nouveau montant HT" [min]="0.01" [minFractionDigits]="2" [maxFractionDigits]="2"
                                  [ngModel]="planAmount()" (ngModelChange)="planAmount.set(+($event ?? 0))" />
              </div>
            }
            <div class="grid grid-cols-3 gap-3">
              <gds-input class="col-span-2" label="Client à facturer *" [disabled]="!planEditable()"
                         [ngModel]="planCustomer()" (ngModelChange)="planCustomer.set($event ?? '')" />
              <gds-input-number label="TVA (%) *" [min]="0" [max]="100" [maxFractionDigits]="2" [disabled]="!planEditable()"
                                [ngModel]="planVatRate()" (ngModelChange)="planVatRate.set($event)" />
              <gds-input label="N° de TVA" [disabled]="!planEditable()"
                         [ngModel]="planVat()" (ngModelChange)="planVat.set($event ?? '')" />
              <gds-input class="col-span-2" label="Adresse" [disabled]="!planEditable()"
                         [ngModel]="planAddress()" (ngModelChange)="planAddress.set($event ?? '')" />
            </div>

            <div class="flex flex-col gap-2" role="group" aria-label="Échéances">
              @for (row of planRows(); track $index; let i = $index) {
                <div class="grid grid-cols-12 items-end gap-2">
                  <gds-input class="col-span-5" [ariaLabel]="'Libellé de l’échéance ' + (i + 1)" placeholder="Libellé" [disabled]="!planEditable()"
                             [ngModel]="row.label" (ngModelChange)="updateRow(i, { label: $event ?? '' })" />
                  <gds-input class="col-span-3" type="date" [ariaLabel]="'Date de l’échéance ' + (i + 1)" [disabled]="!planEditable()"
                             [ngModel]="row.dueDate" (ngModelChange)="updateRow(i, { dueDate: $event ?? '' })" />
                  <gds-input-number class="col-span-3" [ariaLabel]="'Montant de l’échéance ' + (i + 1)" [min]="0.01"
                                    [minFractionDigits]="2" [maxFractionDigits]="2" [disabled]="!planEditable()"
                                    [ngModel]="row.amount" (ngModelChange)="updateRow(i, { amount: +($event ?? 0) })" />
                  @if (planEditable()) {
                    <gds-button class="col-span-1" variant="ghost" size="sm" iconOnly [ariaLabel]="'Retirer l’échéance ' + (i + 1)" (click)="removeRow(i)">
                      <gds-icon name="x" [size]="16" />
                    </gds-button>
                  }
                </div>
              }
              @if (planEditable()) {
                <div>
                  <gds-button variant="ghost" size="sm" (click)="addRow()">
                    <gds-icon gdsIconLeading name="plus" [size]="16" />
                    Ajouter une échéance
                  </gds-button>
                </div>
              }
            </div>

            <div class="flex justify-between text-sm text-ink">
              <span>Total des échéances : <b>{{ planTotal() | number:'1.2-2' }}</b></span>
              @if (planGap() !== 0) {
                <span class="text-accent-red">Écart avec le contrat : {{ planGap() | number:'1.2-2' }}</span>
              } @else {
                <span class="text-accent-green">Somme conforme</span>
              }
            </div>
            @if (planError()) { <gt-alert variant="danger">{{ planError() }}</gt-alert> }
          </div>
        }
        <div gdsFooter class="flex justify-end gap-2">
          <gds-button variant="secondary" (click)="showPlanDialog.set(false)">Fermer</gds-button>
          @if (planEditable()) {
            <gds-button [loading]="isSubmitting()" [disabled]="!planValid()" (click)="savePlan()">
              <gds-icon gdsIconLeading name="check" [size]="18" />
              {{ planAmend() ? 'Enregistrer l’avenant' : 'Enregistrer le plan' }}
            </gds-button>
          }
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

  // ── Plan de facturation ──
  /** Visibilité du dialogue de plan. */
  protected readonly showPlanDialog = signal(false);
  /** Contrat dont on édite le plan. */
  protected readonly planContract = signal<FinancialContract | null>(null);
  /** Échéances en cours d'édition. */
  protected readonly planRows = signal<ContractInstallment[]>([]);
  /** Erreur du serveur lors de l'enregistrement du plan. */
  protected readonly planError = signal<string | null>(null);
  protected readonly planCustomer = signal('');
  protected readonly planVat = signal('');
  protected readonly planAddress = signal('');
  protected readonly planVatRate = signal<number | null>(21);
  /** Montant visé par le plan (celui du contrat ; modifiable dans un avenant). */
  protected readonly planAmount = signal(0);
  protected readonly planReason = signal('');

  /** Avenant : contrat actif qui a déjà un plan. */
  protected readonly planAmend = computed(() =>
    this.planContract()?.status === ContractStatus.ACTIVE && (this.planContract()?.installments?.length ?? 0) > 0);

  /** Le plan se modifie sur un brouillon, ou par avenant sur un contrat actif. */
  protected readonly planEditable = computed(() => this.planContract()?.status === ContractStatus.DRAFT || this.planAmend());

  /** Somme des échéances saisies. */
  protected readonly planTotal = computed(() =>
    Math.round(this.planRows().reduce((sum, r) => sum + (Number(r.amount) || 0), 0) * 100) / 100);

  /** Écart entre la somme des échéances et le montant visé (0 = conforme). */
  protected readonly planGap = computed(() => Math.round((this.planTotal() - this.planAmount()) * 100) / 100);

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
    { field: 'plan', header: 'Plan' },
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

  /** Plan complet et cohérent, prêt à être envoyé. */
  protected planValid(): boolean {
    const rate = this.planVatRate();
    return this.planCustomer().trim().length > 0 && rate !== null && rate >= 0 && rate <= 100
      && this.planRows().length > 0 && this.planRows().every(r => !!r.dueDate && Number(r.amount) >= 0.01)
      && this.planGap() === 0 && this.planAmount() > 0 && (!this.planAmend() || this.planReason().trim().length > 0);
  }

  /**
   * @param contract contrat
   * @returns libellé du bouton d'échéancier selon le statut et la présence d'un plan
   */
  protected planButtonLabel(contract: FinancialContract): string {
    if (!contract.installments?.length) {
      return 'Plan';
    }
    return contract.status === ContractStatus.DRAFT ? 'Modifier' : contract.status === ContractStatus.ACTIVE ? 'Avenant' : 'Voir';
  }

  /**
   * @param contract contrat
   * @returns vrai si le plan peut s'ouvrir (brouillon, ou contrat actif ayant déjà un plan)
   */
  protected canOpenPlan(contract: FinancialContract): boolean {
    if (contract.status === ContractStatus.DRAFT) {
      return true;
    }
    return contract.status === ContractStatus.ACTIVE && !!contract.installments?.length;
  }

  /**
   * Ouvre le plan de facturation d'un contrat (modifiable en brouillon, par avenant s'il est actif).
   *
   * @param contract contrat
   */
  protected openPlan(contract: FinancialContract): void {
    this.planContract.set(contract);
    this.planCustomer.set(contract.billingCustomerName ?? '');
    this.planVat.set(contract.billingCustomerVat ?? '');
    this.planAddress.set(contract.billingCustomerAddress ?? '');
    this.planVatRate.set(contract.billingVatRate ?? 21);
    this.planAmount.set(contract.amount);
    this.planReason.set('');
    this.planRows.set(contract.installments?.length
      ? contract.installments.map(i => ({ position: i.position, label: i.label ?? '', dueDate: i.dueDate, amount: i.amount }))
      : [{ label: '', dueDate: '', amount: contract.amount }]);
    this.planError.set(null);
    this.showPlanDialog.set(true);
  }

  /** Ajoute une échéance vide (sans rang : nouvelle échéance). */
  protected addRow(): void {
    this.planRows.update(rows => [...rows, { label: '', dueDate: '', amount: 0 }]);
  }

  /** @param index rang de l'échéance à retirer */
  protected removeRow(index: number): void {
    this.planRows.update(rows => rows.filter((_, i) => i !== index));
  }

  /**
   * @param index rang
   * @param patch champs modifiés
   */
  protected updateRow(index: number, patch: Partial<ContractInstallment>): void {
    this.planRows.update(rows => rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  /** Envoie le plan ; le serveur revérifie la somme et le statut du contrat. */
  protected savePlan(): void {
    const contract = this.planContract();
    if (!contract || !this.planValid()) {
      return;
    }
    this.isSubmitting.set(true);
    this.planError.set(null);
    const base = {
      customerName: this.planCustomer().trim(),
      customerVat: this.planVat().trim() || undefined,
      customerAddress: this.planAddress().trim() || undefined,
      vatRate: this.planVatRate()!,
    };
    const rows = this.planRows().map(r => ({ label: r.label?.trim() || undefined, dueDate: r.dueDate, amount: r.amount }));
    const call = this.planAmend()
      ? this.ctcService.amendBillingPlan(contract.id, {
          ...base,
          reason: this.planReason().trim(),
          contractAmount: this.planAmount() !== contract.amount ? this.planAmount() : undefined,
          installments: this.planRows().map((r, i) => ({ ...rows[i], position: r.position })),
        })
      : this.ctcService.setBillingPlan(contract.id, { ...base, installments: rows });
    call.subscribe({
      next: updated => {
        this.contracts.update(list => list.map(c => (c.id === updated.id ? updated : c)));
        this.isSubmitting.set(false);
        this.showPlanDialog.set(false);
      },
      error: (e: HttpErrorResponse) => {
        this.isSubmitting.set(false);
        this.planError.set(e.error?.detail ?? 'Enregistrement impossible');
      },
    });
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
