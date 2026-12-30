import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, SlicePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import {
  GdsBadge, GdsBadgeVariant, GdsButton, GdsCard, GdsIcon, GdsInput, GdsModal, GdsSelect, GdsToastService,
} from '@gilmotech/design-system';
import { GtPageHeader, GtTooltip } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { PharmacyService } from '../../../core/services/pharmacy.service';
import {
  DrugStock,
  STOCK_STATUS_LABEL,
  STOCK_STATUS_OPTIONS,
  STOCK_STATUS_SEVERITY,
  StockStatus,
} from '../../../core/models/pharmacy.model';

/**
 * Composant liste et gestion des stocks de médicaments expérimentaux.
 *
 * <p>Affiche un tableau paginé des stocks avec filtrage par texte libre et par statut.
 * La coloration des lignes indique les niveaux d'urgence liés à la péremption :
 * rouge pour J-7, jaune pour J-30.
 *
 * <p>Un dialog permet de changer le statut d'une unité de stock sélectionnée
 * (ex : QUARANTINE → AVAILABLE).
 */
@Component({
  selector: 'app-drug-stock',
  standalone: true,
  imports: [
    DatePipe,
    SlicePipe,
    RouterLink,
    FormsModule,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsIcon,
    GdsInput,
    GdsModal,
    GdsSelect,
    GdsTable,
    GdsTableCell,
    GtPageHeader,
    GtTooltip,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Stocks de médicaments" [subtitle]="filteredStocks().length + ' unité(s) affichée(s)'">
        <a routerLink="/pharmacy/receive" class="no-underline">
          <gds-button>
            <gds-icon gdsIconLeading name="plus" [size]="18" />
            Réceptionner un stock
          </gds-button>
        </a>
      </gt-page-header>

      <!-- Filtres -->
      <div class="flex flex-wrap items-end gap-3">
        <div class="w-full sm:w-72">
          <gds-input
            label="Recherche"
            type="search"
            placeholder="Médicament, lot, emplacement…"
            leadingIcon="search"
            [clearable]="true"
            [ngModel]="filterText()"
            (ngModelChange)="filterText.set($event ?? '')"
          />
        </div>
        <div class="w-full sm:w-56">
          <gds-select
            label="Statut"
            [options]="statusOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Tous les statuts"
            [clearable]="true"
            clearLabel="Effacer le filtre"
            [ngModel]="filterStatus()"
            (ngModelChange)="filterStatus.set($event ?? null)"
          />
        </div>
      </div>

      <!-- Tableau -->
      <gds-card variant="outlined" padding="p-0">
        <gds-table
          [value]="filteredStocks()"
          [columns]="columns"
          [loading]="isLoading()"
          [rowClass]="rowClass"
          dataKey="id"
          paginator
          [rows]="15"
          [rowsPerPageOptions]="[15, 30, 50]"
          sortable
          size="sm"
          ariaLabel="Stocks de médicaments"
          emptyMessage="Aucun stock trouvé."
          rowsPerPageLabel="Lignes par page"
          paginationLabel="Pagination"
          firstPageLabel="Première page"
          previousPageLabel="Page précédente"
          nextPageLabel="Page suivante"
          lastPageLabel="Dernière page"
          pageLinkLabel="Page {page}"
          currentPageReportTemplate="{first} – {last} sur {totalRecords}"
        >
          <ng-template gdsCell="drugName" let-row="row">
            <span class="font-medium text-ink">{{ row.drugName }}</span>
          </ng-template>
          <ng-template gdsCell="studyId" let-row="row">
            <span class="font-mono text-xs text-ink-soft">{{ row.studyId | slice:0:8 }}…</span>
          </ng-template>
          <ng-template gdsCell="batchNumber" let-row="row">
            <span class="font-mono text-xs">{{ row.batchNumber }}</span>
          </ng-template>
          <ng-template gdsCell="quantity" let-row="row">
            <span class="font-semibold">{{ row.quantity }}</span>
          </ng-template>
          <ng-template gdsCell="location" let-row="row">
            <span class="text-xs text-ink-soft">{{ row.location ?? '—' }}</span>
          </ng-template>
          <ng-template gdsCell="expiryDate" let-row="row">
            <span class="inline-flex items-center gap-1 text-xs">
              {{ row.expiryDate | date:'dd/MM/yyyy' }}
              @if (expiryLevel(row) === 'urgent') {
                <gds-badge variant="danger" size="sm">J-7</gds-badge>
              } @else if (expiryLevel(row) === 'soon') {
                <gds-badge variant="warning" size="sm">J-30</gds-badge>
              }
            </span>
          </ng-template>
          <ng-template gdsCell="statusLabel" let-row="row">
            <gds-badge [variant]="getStatusVariant(row)" dot>{{ statusLabel(row) }}</gds-badge>
          </ng-template>
          <ng-template gdsCell="actions" let-row="row">
            <gds-button
              size="sm"
              variant="ghost"
              iconOnly
              ariaLabel="Changer le statut"
              gtTooltip="Changer le statut"
              (click)="openStatusDialog(row)"
            >
              <gds-icon name="pencil" [size]="16" />
            </gds-button>
          </ng-template>
        </gds-table>
      </gds-card>

    </div>

    <!-- Modale changement de statut -->
    <gds-modal
      [open]="showStatusDialog()"
      heading="Changer le statut du stock"
      size="sm"
      closeLabel="Fermer"
      (dismiss)="closeStatusDialog()"
    >
      @if (selectedStock(); as stock) {
        <div class="flex flex-col gap-4">
          <div>
            <p class="m-0 text-sm text-ink-soft">Médicament</p>
            <p class="m-0 font-semibold text-ink">{{ stock.drugName }}</p>
          </div>
          <div>
            <p class="m-0 text-sm text-ink-soft">Lot</p>
            <p class="m-0 font-mono text-sm text-ink">{{ stock.batchNumber }}</p>
          </div>
          <gds-select
            label="Nouveau statut"
            [options]="statusOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner un statut"
            [ngModel]="newStatus()"
            (ngModelChange)="newStatus.set($event ?? null)"
          />
        </div>
      }
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="closeStatusDialog()">Annuler</gds-button>
        <gds-button [disabled]="!newStatus()" [loading]="isUpdating()" (click)="confirmStatusChange()">
          Confirmer
        </gds-button>
      </div>
    </gds-modal>
  `,
})
export class DrugStockComponent implements OnInit {

  private readonly pharmacyService = inject(PharmacyService);

  /** Indicateur de chargement initial. */
  protected readonly isLoading = signal(false);

  /** Indicateur de mise à jour de statut en cours. */
  protected readonly isUpdating = signal(false);

  /** Liste brute de tous les stocks chargés depuis l'API. */
  protected readonly stocks = signal<DrugStock[]>([]);

  /** Filtre texte libre (médicament, lot, emplacement). */
  protected readonly filterText = signal('');

  /** Filtre par statut de stock. */
  protected readonly filterStatus = signal<StockStatus | null>(null);

  /** Stock sélectionné pour le changement de statut. */
  protected readonly selectedStock = signal<DrugStock | null>(null);

  /** Nouveau statut choisi dans la modale. */
  protected readonly newStatus = signal<StockStatus | null>(null);

  /** Visibilité de la modale de changement de statut. */
  protected readonly showStatusDialog = signal(false);

  private readonly toast = inject(GdsToastService);

  /** Options des listes de statuts (filtre et modale). */
  protected readonly statusOptions = STOCK_STATUS_OPTIONS;

  /** Colonnes du tableau. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'drugName',    header: 'Médicament',  sortable: true },
    { field: 'studyId',     header: 'Étude' },
    { field: 'batchNumber', header: 'Lot',         sortable: true },
    { field: 'quantity',    header: 'Quantité',    sortable: true, align: 'end' },
    { field: 'unit',        header: 'Unité' },
    { field: 'location',    header: 'Emplacement' },
    { field: 'expiryDate',  header: 'Péremption',  sortable: true },
    { field: 'statusLabel', header: 'Statut' },
    { field: 'actions',     header: '', align: 'end' },
  ];

  /** Coloration des lignes selon la péremption (jetons du thème, clair et sombre). */
  protected readonly rowClass = (stock: DrugStock): string => {
    const level = this.expiryLevel(stock);
    if (level === 'urgent') return 'bg-accent-red-soft';
    if (level === 'soon') return 'bg-accent-amber-soft';
    return '';
  };

  /**
   * Liste filtrée calculée à partir des signaux filterText et filterStatus.
   */
  protected readonly filteredStocks = computed(() => {
    const text = this.filterText().toLowerCase().trim();
    const status = this.filterStatus();
    return this.stocks().filter(s => {
      const matchText =
        !text ||
        s.drugName.toLowerCase().includes(text) ||
        s.batchNumber.toLowerCase().includes(text) ||
        (s.location ?? '').toLowerCase().includes(text);
      const matchStatus = !status || s.status === status;
      return matchText && matchStatus;
    });
  });

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadStocks();
  }

  /**
   * Charge la liste complète des stocks depuis l'API.
   */
  private loadStocks(): void {
    this.isLoading.set(true);
    this.pharmacyService.getStocks().subscribe({
      next: stocks => {
        this.stocks.set(stocks);
        this.isLoading.set(false);
      },
      error: err => {
        console.error('Erreur chargement stocks', err);
        this.toast.error('Impossible de charger les stocks.');
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Libellé français du statut d'un stock.
   *
   * @param stock unité de stock
   * @returns libellé du statut
   */
  protected statusLabel(stock: DrugStock): string {
    return STOCK_STATUS_LABEL[stock.status] ?? stock.statusLabel;
  }

  /**
   * Variante de badge selon le statut du stock.
   *
   * @param stock unité de stock
   * @returns variante du badge
   */
  protected getStatusVariant(stock: DrugStock): GdsBadgeVariant {
    return STOCK_STATUS_SEVERITY[stock.status] ?? 'info';
  }

  /**
   * Niveau d'urgence de péremption d'une unité de stock.
   *
   * @param stock unité de stock
   * @returns `urgent` (J-7 ou dépassée), `soon` (J-30) ou `none`
   */
  protected expiryLevel(stock: DrugStock): 'urgent' | 'soon' | 'none' {
    if (!stock.expiryDate) return 'none';
    const diffDays = Math.ceil(
      (new Date(stock.expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
    );
    if (diffDays <= 7) return 'urgent';
    if (diffDays <= 30) return 'soon';
    return 'none';
  }

  /**
   * Ouvre le dialog de changement de statut pour un stock donné.
   *
   * @param stock unité de stock à modifier
   */
  protected openStatusDialog(stock: DrugStock): void {
    this.selectedStock.set(stock);
    this.newStatus.set(stock.status);
    this.showStatusDialog.set(true);
  }

  /**
   * Ferme le dialog de changement de statut sans effectuer de modification.
   */
  protected closeStatusDialog(): void {
    this.showStatusDialog.set(false);
    this.selectedStock.set(null);
    this.newStatus.set(null);
  }

  /**
   * Confirme et applique le changement de statut via l'API.
   */
  protected confirmStatusChange(): void {
    const stock = this.selectedStock();
    const status = this.newStatus();
    if (!stock || !status) return;
    this.isUpdating.set(true);
    this.pharmacyService.updateStockStatus(stock.id, status).subscribe({
      next: updated => {
        this.stocks.update(list =>
          list.map(s => (s.id === updated.id ? updated : s)),
        );
        this.isUpdating.set(false);
        this.closeStatusDialog();
        this.toast.success('Statut du stock mis à jour.');
      },
      error: err => {
        console.error('Erreur changement statut', err);
        this.toast.error('Impossible de modifier le statut du stock.');
        this.isUpdating.set(false);
      },
    });
  }
}
