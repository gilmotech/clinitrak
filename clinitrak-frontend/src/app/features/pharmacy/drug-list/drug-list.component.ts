import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GdsBadge, GdsButton, GdsCard, GdsIcon } from '@gilmotech/design-system';
import { GtPageHeader } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { DRUG_REGULATORY_SEVERITY, InvestigationalDrug } from '../../../core/models/pharmacy.model';
import { SystemRole } from '../../../core/models/user.model';
import { PharmacyService } from '../../../core/services/pharmacy.service';
import { hasAnyRole } from '../../../core/store/auth.store';

/**
 * Liste des médicaments expérimentaux du tenant, point d'entrée de la création (bouton « Nouveau médicament »,
 * rôle PHARMACIST) et de la fiche d'un médicament (champs personnalisés).
 */
@Component({
  selector: 'app-drug-list',
  standalone: true,
  imports: [RouterLink, GdsBadge, GdsButton, GdsCard, GdsIcon, GdsTable, GdsTableCell, GtPageHeader],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-4">
      <gt-page-header heading="Médicaments expérimentaux" [subtitle]="drugs().length + ' médicament(s)'">
        @if (canCreate()) {
          <a routerLink="/pharmacy/drugs/new" class="no-underline">
            <gds-button>
              <gds-icon gdsIconLeading name="plus" [size]="18" />
              Nouveau médicament
            </gds-button>
          </a>
        }
      </gt-page-header>

      <gds-card variant="outlined" padding="p-0">
        <gds-table
          [value]="drugs()" [columns]="columns" [loading]="loading()" dataKey="id" paginator [rows]="15" [sortable]="false"
          ariaLabel="Médicaments expérimentaux" emptyMessage="Aucun médicament"
          rowsPerPageLabel="Lignes par page" paginationLabel="Pagination" firstPageLabel="Première page"
          previousPageLabel="Page précédente" nextPageLabel="Page suivante" lastPageLabel="Dernière page"
          pageLinkLabel="Page {page}" currentPageReportTemplate="{first} – {last} sur {totalRecords}"
        >
          <ng-template gdsCell="drugName" let-drug="row"><span class="font-medium text-ink">{{ drug.drugName }}</span></ng-template>
          <ng-template gdsCell="regulatoryStatusLabel" let-drug="row">
            <gds-badge [variant]="severity(drug)" dot>{{ drug.regulatoryStatusLabel }}</gds-badge>
          </ng-template>
          <ng-template gdsCell="actions" let-drug="row">
            <a [routerLink]="['/pharmacy/drugs', drug.id]" class="no-underline"><gds-button variant="ghost" size="sm">Ouvrir</gds-button></a>
          </ng-template>
        </gds-table>
      </gds-card>
    </div>
  `,
})
export class DrugListComponent implements OnInit {
  /** Colonnes du tableau. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'drugName', header: 'Nom' },
    { field: 'formLabel', header: 'Forme galénique' },
    { field: 'categoryLabel', header: 'Catégorie' },
    { field: 'regulatoryStatusLabel', header: 'Statut réglementaire' },
    { field: 'actions', header: '', align: 'end' },
  ];

  private readonly pharmacy = inject(PharmacyService);

  /** Droit de création (aligné sur le serveur). */
  protected readonly canCreate = hasAnyRole(SystemRole.PHARMACIST);
  /** Médicaments chargés. */
  protected readonly drugs = signal<InvestigationalDrug[]>([]);
  /** Chargement en cours. */
  protected readonly loading = signal(false);

  ngOnInit(): void {
    this.loading.set(true);
    this.pharmacy.getDrugs().subscribe({
      next: d => { this.drugs.set(d); this.loading.set(false); },
      error: () => this.loading.set(false),
    });
  }

  /**
   * Variante du badge de statut réglementaire.
   *
   * @param drug médicament
   * @returns variante de badge
   */
  protected severity(drug: InvestigationalDrug) {
    return DRUG_REGULATORY_SEVERITY[drug.regulatoryStatus] ?? 'info';
  }
}
