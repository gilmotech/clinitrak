import { CustomValuesPanelComponent } from '../../../shared/components/custom-values-panel/custom-values-panel.component';
import { LabelPipe } from '../../../core/labels/labels.service';
import { registerCtcLabels } from '../../../core/labels/ctc.labels';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { CalendarModule } from 'primeng/calendar';
import { CardModule } from 'primeng/card';
import { ChartModule } from 'primeng/chart';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputNumberModule } from 'primeng/inputnumber';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { CtcService } from '../../../core/services/ctc.service';
import { hasAnyRole } from '../../../core/store/auth.store';
import { SystemRole } from '../../../core/models/user.model';
import {
  CONTRACT_STATUS_SEVERITY,
  CONTRACT_TYPE_OPTIONS,
  ContractStatus,
  ContractInstallment,
  ContractType,
  Currency,
  FinancialContract,
} from '../../../core/models/ctc.model';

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
 * contrats actifs), deux charts PrimeNG (doughnut répartition par statut, bar
 * montants par type) et un tableau complet des contrats.
 *
 * <p>Les données des charts sont calculées via des {@link computed} réactifs
 * depuis la liste des contrats.
 */
@Component({
  selector: 'app-financial-dashboard',
  standalone: true,
  imports: [LabelPipe, CustomValuesPanelComponent, 
    CommonModule,
    DatePipe,
    ReactiveFormsModule,
    FormsModule,
    ButtonModule,
    CalendarModule,
    CardModule,
    ChartModule,
    DialogModule,
    DropdownModule,
    InputNumberModule,
    TableModule,
    TagModule,
  ],
  template: `
    <div class="tw-space-y-6">

      <!-- En-tête -->
      <div class="tw-flex tw-items-center tw-justify-between">
        <div>
          <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900">Contrats financiers</h2>
          <p class="tw-text-sm tw-text-gray-500 tw-mt-1">Gestion des conventions et contrats d'études</p>
        </div>
        <p-button
          label="Nouveau contrat"
          icon="pi pi-plus"
          severity="primary"
          (onClick)="openCreateDialog()"
        />
      </div>

      <!-- Chargement -->
      @if (isLoading()) {
        <div class="tw-flex tw-justify-center tw-py-12">
          <i class="pi pi-spin pi-spinner tw-text-4xl tw-text-blue-500"></i>
        </div>
      }

      @if (!isLoading()) {

        <!-- KPI Cards -->
        <div class="tw-grid tw-grid-cols-1 sm:tw-grid-cols-3 tw-gap-4">

          <div class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-flex tw-items-center tw-gap-4 tw-shadow-sm">
            <div class="tw-w-12 tw-h-12 tw-bg-blue-100 tw-rounded-full tw-flex tw-items-center tw-justify-center tw-shrink-0">
              <i class="pi pi-file tw-text-blue-500 tw-text-xl"></i>
            </div>
            <div>
              <p class="tw-text-3xl tw-font-bold tw-text-blue-600">{{ contracts().length }}</p>
              <p class="tw-text-sm tw-text-gray-600 tw-mt-0.5">Total contrats</p>
            </div>
          </div>

          <div class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-flex tw-items-center tw-gap-4 tw-shadow-sm">
            <div class="tw-w-12 tw-h-12 tw-bg-green-100 tw-rounded-full tw-flex tw-items-center tw-justify-center tw-shrink-0">
              <i class="pi pi-euro tw-text-green-500 tw-text-xl"></i>
            </div>
            <div>
              <p class="tw-text-2xl tw-font-bold tw-text-green-600">
                {{ totalAmount() | number:'1.0-0' }} €
              </p>
              <p class="tw-text-sm tw-text-gray-600 tw-mt-0.5">Montant total (EUR)</p>
            </div>
          </div>

          <div class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-flex tw-items-center tw-gap-4 tw-shadow-sm">
            <div class="tw-w-12 tw-h-12 tw-bg-emerald-100 tw-rounded-full tw-flex tw-items-center tw-justify-center tw-shrink-0">
              <i class="pi pi-check-circle tw-text-emerald-500 tw-text-xl"></i>
            </div>
            <div>
              <p class="tw-text-3xl tw-font-bold tw-text-emerald-600">{{ activeContractsCount() }}</p>
              <p class="tw-text-sm tw-text-gray-600 tw-mt-0.5">Contrats actifs</p>
            </div>
          </div>

        </div>

        <!-- Charts -->
        <div class="tw-grid tw-grid-cols-1 lg:tw-grid-cols-2 tw-gap-6">

          <!-- Doughnut : répartition par statut -->
          <div class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-shadow-sm">
            <h3 class="tw-font-semibold tw-text-gray-800 tw-mb-4">Répartition par statut</h3>
            @if (contracts().length > 0) {
              <p-chart
                type="doughnut"
                [data]="doughnutData()"
                [options]="doughnutOptions"
                height="250px"
              />
            } @else {
              <div class="tw-py-8 tw-text-center tw-text-gray-400">
                <p class="tw-text-sm">Aucune donnée disponible</p>
              </div>
            }
          </div>

          <!-- Bar : montants par type -->
          <div class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-shadow-sm">
            <h3 class="tw-font-semibold tw-text-gray-800 tw-mb-4">Montants par type (EUR)</h3>
            @if (contracts().length > 0) {
              <p-chart
                type="bar"
                [data]="barData()"
                [options]="barOptions"
                height="250px"
              />
            } @else {
              <div class="tw-py-8 tw-text-center tw-text-gray-400">
                <p class="tw-text-sm">Aucune donnée disponible</p>
              </div>
            }
          </div>

        </div>

        <!-- Tableau des contrats -->
        <div class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-shadow-sm tw-overflow-hidden">
          <p-table
            [value]="contracts()"
            [scrollable]="true"
            [paginator]="true"
            [rows]="10"
            emptyMessage="Aucun contrat financier trouvé"
            styleClass="tw-text-sm"
          >
            <ng-template pTemplate="header">
              <tr class="tw-bg-gray-50">
                <th class="tw-font-semibold tw-text-xs tw-text-gray-600 tw-px-3 tw-py-3">{{ 'ctc.contract.study' | t }}</th>
                <th class="tw-font-semibold tw-text-xs tw-text-gray-600 tw-px-3 tw-py-3">{{ 'ctc.contract.type' | t }}</th>
                <th class="tw-font-semibold tw-text-xs tw-text-gray-600 tw-px-3 tw-py-3">{{ 'ctc.contract.date' | t }}</th>
                <th class="tw-font-semibold tw-text-xs tw-text-gray-600 tw-px-3 tw-py-3">{{ 'ctc.contract.amount' | t }}</th>
                <th class="tw-font-semibold tw-text-xs tw-text-gray-600 tw-px-3 tw-py-3">{{ 'ctc.contract.currency' | t }}</th>
                <th class="tw-font-semibold tw-text-xs tw-text-gray-600 tw-px-3 tw-py-3">{{ 'ctc.contract.status' | t }}</th>
                <th class="tw-font-semibold tw-text-xs tw-text-gray-600 tw-px-3 tw-py-3">{{ 'ctc.contract.billing' | t }}</th>
              </tr>
            </ng-template>
            <ng-template pTemplate="body" let-contract>
              <tr class="hover:tw-bg-gray-50">
                <td class="tw-px-3 tw-py-3 tw-font-mono tw-text-xs tw-text-gray-600">
                  {{ contract.studyId | slice:0:8 }}...
                </td>
                <td class="tw-px-3 tw-py-3 tw-text-xs">{{ contract.contractTypeLabel }}</td>
                <td class="tw-px-3 tw-py-3 tw-text-xs">{{ contract.contractDate | date:'dd/MM/yyyy' }}</td>
                <td class="tw-px-3 tw-py-3 tw-text-xs tw-font-semibold tw-text-gray-800">
                  {{ contract.amount | number:'1.2-2' }}
                </td>
                <td class="tw-px-3 tw-py-3 tw-text-xs tw-text-gray-500">{{ contract.currencyLabel }}</td>
                <td class="tw-px-3 tw-py-3">
                  <p-tag
                    [value]="contract.statusLabel"
                    [severity]="getContractStatusSeverity(contract)"
                  />
                </td>
                <td class="tw-px-3 tw-py-3 tw-text-xs">
                  @if (contract.installments?.length) {
                    <span class="tw-text-gray-600">{{ contract.installments.length }} échéance(s)</span>
                  }
                  <p-button
                    [label]="contract.installments?.length ? (contract.status === 'DRAFT' ? 'Modifier' : contract.status === 'ACTIVE' ? 'Avenant' : 'Voir') : 'Plan'"
                    icon="pi pi-calendar"
                    severity="secondary"
                    [text]="true"
                    size="small"
                    [disabled]="contract.status !== 'DRAFT' && contract.status !== 'ACTIVE' || (contract.status === 'ACTIVE' && !contract.installments?.length)"
                    (onClick)="openPlan(contract)"
                  />
                  @if (canActivate() && contract.status === 'DRAFT') {
                    <p-button
                      label="Activer"
                      icon="pi pi-check-circle"
                      severity="success"
                      [text]="true"
                      size="small"
                      (onClick)="askActivate(contract)"
                    />
                  }
                </td>
              </tr>
            </ng-template>
          </p-table>
        </div>

      }

      <!-- Dialog : confirmation d'activation du contrat -->
      <p-dialog
        header="Activer le contrat"
        [visible]="activateTarget() !== null"
        (visibleChange)="$event || cancelActivate()"
        [modal]="true"
        [style]="{ width: '480px' }"
        [draggable]="false"
      >
        <p class="tw-text-sm tw-text-gray-700">
          Activer ce contrat ? Le plan de facturation ne sera plus modifiable que par avenant, et les échéances pourront être facturées.
        </p>
        @if (activateError(); as err) {
          <p class="tw-text-sm tw-text-red-600 tw-mt-3" role="alert">{{ err }}</p>
        }
        <div class="tw-flex tw-justify-end tw-gap-2 tw-mt-4">
          <p-button label="Annuler" severity="secondary" (onClick)="cancelActivate()" />
          <p-button label="Confirmer l'activation" icon="pi pi-check" [loading]="isActivating()" (onClick)="confirmActivate()" />
        </div>
      </p-dialog>

      <!-- Dialog : plan de facturation -->
      <p-dialog
        header="Plan de facturation"
        [(visible)]="showPlanDialog"
        [modal]="true"
        [style]="{ width: '720px' }"
        [draggable]="false"
      >
        @if (planContract(); as pc) {
          <div class="tw-space-y-3 tw-pt-2">
            <app-custom-values-panel objectType="CTC_CONTRACT" [objectId]="pc.id" [editable]="planEditable() || pc.status === 'ACTIVE'" />
            <p class="tw-text-xs tw-text-gray-500">
              Le montant du contrat ({{ pc.amount | number:'1.2-2' }}) est le total HT à étaler : la somme des échéances doit lui être égale.
              Le plan sert à générer les brouillons de facture à chaque échéance.
              @if (planAmend()) {
                <b>Avenant :</b> les échéances déjà facturées ne peuvent plus changer de date ni de montant (le serveur le vérifie) ;
                les autres peuvent être modifiées, supprimées ou ajoutées. Les factures déjà créées ne sont pas modifiées.
              } @else if (!planEditable()) {
                Lecture seule : ce contrat n'est plus modifiable.
              }
            </p>
            @if (planAmend()) {
              <div class="tw-grid tw-grid-cols-3 tw-gap-3">
                <div class="tw-col-span-2 tw-flex tw-flex-col tw-gap-1">
                  <label class="tw-text-sm tw-font-medium tw-text-gray-700">Motif de l'avenant *</label>
                  <input class="tw-border tw-rounded tw-p-2" [(ngModel)]="planReason" placeholder="Ex. : avenant n°1, prolongation de l'étude" />
                </div>
                <div class="tw-flex tw-flex-col tw-gap-1">
                  <label class="tw-text-sm tw-font-medium tw-text-gray-700">Nouveau montant HT</label>
                  <input class="tw-border tw-rounded tw-p-2" type="number" min="0.01" step="0.01"
                         [ngModel]="planAmount()" (ngModelChange)="planAmount.set(+$event)" />
                </div>
              </div>
            }
            <div class="tw-grid tw-grid-cols-3 tw-gap-3">
              <div class="tw-col-span-2 tw-flex tw-flex-col tw-gap-1">
                <label class="tw-text-sm tw-font-medium tw-text-gray-700">{{ 'ctc.billingPlan.customer' | t }} *</label>
                <input class="tw-border tw-rounded tw-p-2" [disabled]="!planEditable()" [(ngModel)]="planCustomer" />
              </div>
              <div class="tw-flex tw-flex-col tw-gap-1">
                <label class="tw-text-sm tw-font-medium tw-text-gray-700">{{ 'ctc.billingPlan.vatRate' | t }} *</label>
                <input class="tw-border tw-rounded tw-p-2" type="number" min="0" max="100" [disabled]="!planEditable()" [(ngModel)]="planVatRate" />
              </div>
              <div class="tw-flex tw-flex-col tw-gap-1">
                <label class="tw-text-sm tw-font-medium tw-text-gray-700">{{ 'ctc.billingPlan.vatNumber' | t }}</label>
                <input class="tw-border tw-rounded tw-p-2" [disabled]="!planEditable()" [(ngModel)]="planVat" />
              </div>
              <div class="tw-col-span-2 tw-flex tw-flex-col tw-gap-1">
                <label class="tw-text-sm tw-font-medium tw-text-gray-700">{{ 'ctc.billingPlan.address' | t }}</label>
                <input class="tw-border tw-rounded tw-p-2" [disabled]="!planEditable()" [(ngModel)]="planAddress" />
              </div>
            </div>

            <div class="tw-space-y-2">
              @for (row of planRows(); track $index; let i = $index) {
                <div class="tw-grid tw-grid-cols-12 tw-gap-2 tw-items-center">
                  <input class="tw-col-span-5 tw-border tw-rounded tw-p-2" placeholder="Libellé" [disabled]="!planEditable()"
                         [ngModel]="row.label" (ngModelChange)="updateRow(i, { label: $event })" />
                  <input class="tw-col-span-3 tw-border tw-rounded tw-p-2" type="date" [disabled]="!planEditable()"
                         [ngModel]="row.dueDate" (ngModelChange)="updateRow(i, { dueDate: $event })" />
                  <input class="tw-col-span-3 tw-border tw-rounded tw-p-2" type="number" min="0.01" step="0.01" [disabled]="!planEditable()"
                         [ngModel]="row.amount" (ngModelChange)="updateRow(i, { amount: +$event })" />
                  @if (planEditable()) {
                    <p-button class="tw-col-span-1" icon="pi pi-trash" severity="danger" [text]="true" (onClick)="removeRow(i)" />
                  }
                </div>
              }
              @if (planEditable()) {
                <p-button label="Ajouter une échéance" icon="pi pi-plus" severity="secondary" [text]="true" (onClick)="addRow()" />
              }
            </div>

            <div class="tw-flex tw-justify-between tw-text-sm">
              <span>Total des échéances : <b>{{ planTotal() | number:'1.2-2' }}</b></span>
              @if (planGap() !== 0) {
                <span class="tw-text-red-600">Écart avec le contrat : {{ planGap() | number:'1.2-2' }}</span>
              } @else {
                <span class="tw-text-green-600">Somme conforme</span>
              }
            </div>
            @if (planError()) {
              <div class="tw-p-2 tw-rounded tw-bg-red-50 tw-text-red-700 tw-text-sm">{{ planError() }}</div>
            }
          </div>
        }
        <ng-template pTemplate="footer">
          <div class="tw-flex tw-justify-end tw-gap-2">
            <p-button label="Fermer" severity="secondary" (onClick)="showPlanDialog = false" />
            @if (planEditable()) {
              <p-button [label]="planAmend() ? 'Enregistrer l’avenant' : 'Enregistrer le plan'" icon="pi pi-check" [loading]="isSubmitting()"
                        [disabled]="!planValid()" (onClick)="savePlan()" />
            }
          </div>
        </ng-template>
      </p-dialog>

      <!-- Dialog : Nouveau contrat -->
      <p-dialog
        header="Nouveau contrat financier"
        [(visible)]="showCreateDialog"
        [modal]="true"
        [style]="{ width: '520px' }"
        [draggable]="false"
      >
        <form [formGroup]="createForm" class="tw-space-y-4 tw-pt-2">

          <div class="tw-flex tw-flex-col tw-gap-1">
            <label class="tw-text-sm tw-font-medium tw-text-gray-700">
              ID Étude <span class="tw-text-red-500">*</span>
            </label>
            <input pInputText formControlName="studyId" placeholder="UUID de l'étude" class="tw-w-full tw-font-mono" />
            @if (createForm.get('studyId')?.invalid && createForm.get('studyId')?.touched) {
              <span class="tw-text-xs tw-text-red-500">Ce champ est obligatoire.</span>
            }
          </div>

          <div class="tw-flex tw-flex-col tw-gap-1">
            <label class="tw-text-sm tw-font-medium tw-text-gray-700">
              Type de contrat <span class="tw-text-red-500">*</span>
            </label>
            <p-dropdown
              formControlName="contractType"
              [options]="contractTypeOptions"
              optionLabel="label"
              optionValue="value"
              placeholder="Sélectionner le type"
              styleClass="tw-w-full"
            />
          </div>

          <div class="tw-flex tw-flex-col tw-gap-1">
            <label class="tw-text-sm tw-font-medium tw-text-gray-700">
              Date du contrat <span class="tw-text-red-500">*</span>
            </label>
            <p-calendar
              formControlName="contractDate"
              dateFormat="dd/mm/yy"
              [showIcon]="true"
              styleClass="tw-w-full"
            />
          </div>

          <div class="tw-grid tw-grid-cols-2 tw-gap-3">
            <div class="tw-flex tw-flex-col tw-gap-1">
              <label class="tw-text-sm tw-font-medium tw-text-gray-700">
                Montant <span class="tw-text-red-500">*</span>
              </label>
              <p-inputNumber
                formControlName="amount"
                [minFractionDigits]="2"
                [maxFractionDigits]="2"
                placeholder="0.00"
                styleClass="tw-w-full"
              />
            </div>
            <div class="tw-flex tw-flex-col tw-gap-1">
              <label class="tw-text-sm tw-font-medium tw-text-gray-700">
                Devise <span class="tw-text-red-500">*</span>
              </label>
              <p-dropdown
                formControlName="currency"
                [options]="currencyOptions"
                optionLabel="label"
                optionValue="value"
                placeholder="Devise"
                styleClass="tw-w-full"
              />
            </div>
          </div>

          <div class="tw-flex tw-flex-col tw-gap-1">
            <label class="tw-text-sm tw-font-medium tw-text-gray-700">{{ 'ctc.billingPlan.paymentTerms' | t }}</label>
            <input pInputText formControlName="paymentTerms" placeholder="Ex : 30 jours fin de mois" class="tw-w-full" />
          </div>

        </form>

        <ng-template pTemplate="footer">
          <div class="tw-flex tw-justify-end tw-gap-2">
            <p-button label="Annuler" severity="secondary" (onClick)="closeCreateDialog()" />
            <p-button
              label="Créer le contrat"
              icon="pi pi-check"
              [loading]="isSubmitting()"
              [disabled]="createForm.invalid"
              (onClick)="submitCreate()"
            />
          </div>
        </ng-template>
      </p-dialog>

    </div>
  `,
})
export class FinancialDashboardComponent implements OnInit {
  /** Libellés du module (personnalisables par établissement). */
  protected readonly labels = registerCtcLabels();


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
  /** Détail de l'erreur ProblemDetail renvoyée par le serveur. */
  protected readonly activateError = signal<string | null>(null);

  /** Visibilité du dialog de création. */
  protected showCreateDialog = false;

  // ── Plan de facturation ──
  /** Visibilité du dialog de plan. */
  protected showPlanDialog = false;
  /** Contrat dont on édite le plan. */
  protected readonly planContract = signal<FinancialContract | null>(null);
  /** Échéances en cours d'édition. */
  protected readonly planRows = signal<ContractInstallment[]>([]);
  /** Message d'erreur du serveur. */
  protected readonly planError = signal<string | null>(null);
  protected planCustomer = '';
  protected planVat = '';
  protected planAddress = '';
  protected planVatRate: number | null = 21;

  /** Montant visé par le plan (celui du contrat ; modifiable dans un avenant). */
  protected readonly planAmount = signal(0);
  protected planReason = '';

  /** Avenant : contrat actif qui a déjà un plan. */
  protected readonly planAmend = computed(() =>
    this.planContract()?.status === ContractStatus.ACTIVE && (this.planContract()?.installments?.length ?? 0) > 0);

  /** Le plan se modifie sur un brouillon, ou par avenant sur un contrat actif. */
  protected readonly planEditable = computed(() => this.planContract()?.status === ContractStatus.DRAFT || this.planAmend());

  /** Somme des échéances saisies, arrondie au centime. */
  protected readonly planTotal = computed(() =>
    Math.round(this.planRows().reduce((s, r) => s + (Number(r.amount) || 0), 0) * 100) / 100);

  /** Écart entre la somme des échéances et le montant du contrat (0 = conforme). */
  protected readonly planGap = computed(() =>
    Math.round((this.planTotal() - this.planAmount()) * 100) / 100);

  /** Plan complet et cohérent, prêt à être envoyé. */
  protected planValid(): boolean {
    return this.planCustomer.trim().length > 0 && this.planVatRate !== null && this.planVatRate >= 0 && this.planVatRate <= 100
    && this.planRows().length > 0 && this.planRows().every(r => !!r.dueDate && Number(r.amount) >= 0.01)
    && this.planGap() === 0 && this.planAmount() > 0 && (!this.planAmend() || this.planReason.trim().length > 0);
  }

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

  /** Données pour le doughnut chart (répartition par statut). */
  protected readonly doughnutData = computed(() => {
    const statusCounts: Record<string, number> = {};
    for (const c of this.contracts()) {
      statusCounts[c.statusLabel] = (statusCounts[c.statusLabel] ?? 0) + 1;
    }
    return {
      labels: Object.keys(statusCounts),
      datasets: [{
        data: Object.values(statusCounts),
        backgroundColor: ['#10b981', '#3b82f6', '#6366f1', '#ef4444'],
      }],
    };
  });

  /** Données pour le bar chart (montants par type de contrat). */
  protected readonly barData = computed(() => {
    const typeTotals: Record<string, number> = {};
    for (const c of this.contracts()) {
      if (c.currency === Currency.EUR) {
        typeTotals[c.contractTypeLabel] = (typeTotals[c.contractTypeLabel] ?? 0) + c.amount;
      }
    }
    return {
      labels: Object.keys(typeTotals),
      datasets: [{
        label: 'Montant (EUR)',
        data: Object.values(typeTotals),
        backgroundColor: '#3b82f6',
      }],
    };
  });

  /** Options du doughnut chart. */
  protected readonly doughnutOptions = {
    responsive: true,
    plugins: { legend: { position: 'bottom' } },
  };

  /** Options du bar chart. */
  protected readonly barOptions = {
    responsive: true,
    plugins: { legend: { display: false } },
    scales: { y: { beginAtZero: true } },
  };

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
   * Ouvre le plan de facturation d'un contrat (modifiable en brouillon, lecture seule sinon).
   *
   * @param contract contrat
   */
  protected openPlan(contract: FinancialContract): void {
    this.planContract.set(contract);
    this.planCustomer = contract.billingCustomerName ?? '';
    this.planVat = contract.billingCustomerVat ?? '';
    this.planAddress = contract.billingCustomerAddress ?? '';
    this.planVatRate = contract.billingVatRate ?? 21;
    this.planAmount.set(contract.amount);
    this.planReason = '';
    this.planRows.set(contract.installments?.length
      ? contract.installments.map(i => ({ position: i.position, label: i.label ?? '', dueDate: i.dueDate, amount: i.amount }))
      : [{ label: '', dueDate: '', amount: contract.amount }]);
    this.planError.set(null);
    this.showPlanDialog = true;
  }

  /** Ajoute une échéance vide. */
  protected addRow(): void {
    this.planRows.update(rows => [...rows, { label: '', dueDate: '', amount: 0 }]);   // sans rang : nouvelle échéance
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
      customerName: this.planCustomer.trim(),
      customerVat: this.planVat.trim() || undefined,
      customerAddress: this.planAddress.trim() || undefined,
      vatRate: this.planVatRate!,
    };
    const rows = this.planRows().map(r => ({ label: r.label?.trim() || undefined, dueDate: r.dueDate, amount: r.amount }));
    const call = this.planAmend()
      ? this.ctcService.amendBillingPlan(contract.id, {
          ...base,
          reason: this.planReason.trim(),
          contractAmount: this.planAmount() !== contract.amount ? this.planAmount() : undefined,
          installments: this.planRows().map((r, i) => ({ ...rows[i], position: r.position })),
        })
      : this.ctcService.setBillingPlan(contract.id, { ...base, installments: rows });
    call.subscribe({
      next: updated => {
        this.contracts.update(list => list.map(c => (c.id === updated.id ? updated : c)));
        this.isSubmitting.set(false);
        this.showPlanDialog = false;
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

  /**
   * Passe le contrat au statut ACTIVE ; en cas d'échec affiche le détail du ProblemDetail.
   */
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
   * Retourne la sévérité PrimeNG Tag pour le statut d'un contrat.
   *
   * @param contract contrat financier
   * @returns sévérité PrimeNG
   */
  protected getContractStatusSeverity(contract: FinancialContract): 'success' | 'info' | 'secondary' | 'contrast' | 'warning' | 'danger' | undefined {
    return CONTRACT_STATUS_SEVERITY[contract.status] ?? 'info';
  }

  /**
   * Formate un objet Date en chaîne ISO 8601.
   *
   * @param date valeur issue du calendrier PrimeNG
   * @returns chaîne yyyy-MM-dd
   */
  private formatDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
