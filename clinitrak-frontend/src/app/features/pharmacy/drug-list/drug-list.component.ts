import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CardModule } from 'primeng/card';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { LabelPipe } from '../../../core/labels/labels.service';
import { registerPharmacyLabels } from '../../../core/labels/pharmacy.labels';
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
  imports: [LabelPipe, CommonModule, RouterLink, CardModule, TableModule, TagModule],
  template: `
    <div class="tw-space-y-4">
      <div class="tw-flex tw-items-center tw-justify-between">
        <div>
          <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900">Médicaments expérimentaux</h2>
          <p class="tw-text-sm tw-text-gray-500 tw-mt-1">{{ drugs().length }} médicament(s)</p>
        </div>
        @if (canCreate()) {
          <a routerLink="/pharmacy/drugs/new" class="p-button p-button-primary tw-inline-flex tw-items-center tw-gap-2">
            <i class="pi pi-plus"></i><span>Nouveau médicament</span>
          </a>
        }
      </div>

      @if (loading()) {
        <div class="tw-flex tw-justify-center tw-py-12">
          <i class="pi pi-spin pi-spinner tw-text-4xl tw-text-blue-500"></i>
        </div>
      } @else {
        <p-card styleClass="tw-border tw-border-gray-100 tw-p-0">
          <p-table [value]="drugs()" [rows]="15" [paginator]="true" styleClass="tw-text-sm" [rowHover]="true">
            <ng-template pTemplate="header">
              <tr class="tw-bg-gray-50">
                <th class="tw-text-xs tw-font-semibold tw-text-gray-600">{{ 'pharmacy.drug.name' | t }}</th>
                <th class="tw-text-xs tw-font-semibold tw-text-gray-600">{{ 'pharmacy.drug.form' | t }}</th>
                <th class="tw-text-xs tw-font-semibold tw-text-gray-600">{{ 'pharmacy.drug.category' | t }}</th>
                <th class="tw-text-xs tw-font-semibold tw-text-gray-600">{{ 'pharmacy.drug.status' | t }}</th>
                <th class="tw-text-xs tw-font-semibold tw-text-gray-600"></th>
              </tr>
            </ng-template>
            <ng-template pTemplate="body" let-drug>
              <tr>
                <td class="tw-px-3 tw-py-2 tw-font-medium tw-text-gray-800">{{ drug.drugName }}</td>
                <td class="tw-px-3 tw-py-2">{{ drug.formLabel }}</td>
                <td class="tw-px-3 tw-py-2">{{ drug.categoryLabel }}</td>
                <td class="tw-px-3 tw-py-2">
                  <p-tag [value]="drug.regulatoryStatusLabel" [severity]="severity(drug)" />
                </td>
                <td class="tw-px-3 tw-py-2">
                  <a [routerLink]="['/pharmacy/drugs', drug.id]" class="tw-text-xs tw-text-blue-600 hover:tw-underline">Ouvrir</a>
                </td>
              </tr>
            </ng-template>
            <ng-template pTemplate="emptymessage">
              <tr><td colspan="5" class="tw-py-10 tw-text-center tw-text-gray-400">Aucun médicament</td></tr>
            </ng-template>
          </p-table>
        </p-card>
      }
    </div>
  `,
})
export class DrugListComponent implements OnInit {
  /** Libellés du module (personnalisables par établissement). */
  protected readonly labels = registerPharmacyLabels();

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
   * Sévérité du tag de statut réglementaire.
   *
   * @param drug médicament
   * @returns sévérité PrimeNG
   */
  protected severity(drug: InvestigationalDrug) {
    return DRUG_REGULATORY_SEVERITY[drug.regulatoryStatus] ?? 'info';
  }
}
