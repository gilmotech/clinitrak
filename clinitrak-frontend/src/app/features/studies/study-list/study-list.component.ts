import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsSelect,
} from '@gilmotech/design-system';
import { GtPageHeader, GtTooltip } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn, GdsTableLazyEvent } from '@gilmotech/design-system/table';
import { StudyService } from '../../../core/services/study.service';
import { hasAnyRole } from '../../../core/store/auth.store';
import { SystemRole } from '../../../core/models/user.model';
import {
  STUDY_PHASE_OPTIONS,
  STUDY_STATUS_OPTIONS,
  STUDY_TYPE_OPTIONS,
  SPONSOR_TYPE_OPTIONS,
  StudySearchCriteria,
  StudySummaryResponse,
} from '../../../core/models/study.model';
import { StudyStatusBadgeComponent } from '../../../shared/components/study-status-badge/study-status-badge.component';

/**
 * Composant de liste des études cliniques.
 *
 * <p>Affiche un panneau de recherche avancée et un tableau paginé et triable
 * (gds-table en mode lazy, côté serveur) des études cliniques.
 *
 * <p>Les données sont récupérées via {@link StudyService#searchStudies}.
 */
@Component({
  selector: 'app-study-list',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    GdsButton,
    GdsCard,
    GdsCheckbox,
    GdsIcon,
    GdsInput,
    GdsSelect,
    GdsTable,
    GdsTableCell,
    GtPageHeader,
    GtTooltip,
    StudyStatusBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Études cliniques" [subtitle]="totalRecords() + ' étude(s) trouvée(s)'">
        @if (canCreate()) {
          <a routerLink="/studies/new" class="no-underline">
            <gds-button>
              <gds-icon gdsIconLeading name="plus" [size]="18" />
              Nouvelle étude
            </gds-button>
          </a>
        }
      </gt-page-header>

      <!-- Recherche avancée -->
      <gds-card variant="outlined" padding="p-5">
        <h2 class="mb-4 text-lg font-semibold text-ink">Recherche avancée</h2>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <gds-input label="Titre / mot-clé" placeholder="Rechercher dans le titre…" [(ngModel)]="searchForm.titleKeyword" />
          <gds-input label="Acronyme" placeholder="Acronyme…" [(ngModel)]="searchForm.acronym" />
          <gds-input label="N° éthique" placeholder="N° comité d'éthique…" [(ngModel)]="searchForm.ethicsNumber" />
          <gds-input label="N° EudraCT" placeholder="EudraCT…" [(ngModel)]="searchForm.eudractNumber" />
          <gds-select
            label="Type d'étude"
            [options]="studyTypeOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Tous les types"
            clearable
            clearLabel="Effacer le filtre"
            [(ngModel)]="searchForm.studyType"
          />
          <gds-select
            label="Statut"
            [options]="studyStatusOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Tous les statuts"
            clearable
            clearLabel="Effacer le filtre"
            [(ngModel)]="searchForm.status"
          />
          <gds-select
            label="Phase"
            [options]="studyPhaseOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Toutes les phases"
            clearable
            clearLabel="Effacer le filtre"
            [(ngModel)]="searchForm.phase"
          />
          <gds-select
            label="Type de sponsor"
            [options]="sponsorTypeOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Tous les sponsors"
            clearable
            clearLabel="Effacer le filtre"
            [(ngModel)]="searchForm.sponsorType"
          />
          <div class="flex items-end pb-2">
            <gds-checkbox label="Sponsor CUSL uniquement" [(ngModel)]="searchForm.isSponsorCusl" />
          </div>
        </div>

        <div class="mt-4 flex gap-2 border-t border-border pt-4">
          <gds-button [loading]="isLoading()" (click)="onSearch()">
            <gds-icon gdsIconLeading name="search" [size]="18" />
            Rechercher
          </gds-button>
          <gds-button variant="secondary" (click)="onReset()">
            <gds-icon gdsIconLeading name="refresh-cw" [size]="18" />
            Réinitialiser
          </gds-button>
        </div>
      </gds-card>

      <!-- Tableau des études -->
      <gds-card variant="outlined" padding="p-0 overflow-x-auto">
        <gds-table
          [value]="studies()"
          [columns]="columns"
          [loading]="isLoading()"
          dataKey="id"
          lazy
          paginator
          sortable
          [rows]="pageSize()"
          [rowsPerPageOptions]="[10, 20, 50]"
          [totalRecords]="totalRecords()"
          size="sm"
          striped
          ariaLabel="Liste des études cliniques"
          emptyMessage="Aucune étude trouvée pour ces critères de recherche."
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
          <ng-template gdsCell="studyNumber" let-row="row">
            <a [routerLink]="['/studies', row.id]" class="whitespace-nowrap font-mono text-sm text-brand-700 hover:underline">
              {{ row.studyNumber }}
            </a>
          </ng-template>

          <ng-template gdsCell="title" let-row="row">
            <span class="line-clamp-2 max-w-xs text-sm text-ink" [title]="row.title">{{ row.title }}</span>
          </ng-template>

          <ng-template gdsCell="acronym" let-row="row">
            <span class="text-sm text-ink-soft">{{ row.acronym ?? '—' }}</span>
          </ng-template>

          <ng-template gdsCell="studyType" let-row="row">
            <span class="text-sm">{{ studyTypeLabel(row.studyType) }}</span>
          </ng-template>

          <ng-template gdsCell="currentStatus" let-row="row">
            <ct-study-status-badge [status]="row.currentStatus" />
          </ng-template>

          <ng-template gdsCell="startDate" let-row="row">
            <span class="whitespace-nowrap text-sm">{{ row.startDate ? (row.startDate | date:'dd/MM/yyyy') : '—' }}</span>
          </ng-template>

          <ng-template gdsCell="currentEnrollment" let-row="row">
            <span class="text-sm">
              @if (row.targetEnrollment) {
                {{ row.currentEnrollment }}/{{ row.targetEnrollment }}
              } @else {
                {{ row.currentEnrollment }}
              }
            </span>
          </ng-template>

          <ng-template gdsCell="isSponsorCusl" let-row="row">
            @if (row.isSponsorCusl) {
              <gds-icon name="check-circle" [size]="18" class="text-success" />
              <span class="sr-only">Oui</span>
            } @else {
              <gds-icon name="minus" [size]="18" class="text-ink-faint" />
              <span class="sr-only">Non</span>
            }
          </ng-template>

          <ng-template gdsCell="actions" let-row="row">
            <div class="flex justify-end gap-0.5">
              <a [routerLink]="['/studies', row.id]" class="no-underline">
                <gds-button variant="ghost" size="sm" iconOnly ariaLabel="Voir le détail" gtTooltip="Voir le détail">
                  <gds-icon name="eye" [size]="18" />
                </gds-button>
              </a>
              @if (canEdit()) {
                <a [routerLink]="['/studies', row.id, 'edit']" class="no-underline">
                  <gds-button variant="ghost" size="sm" iconOnly ariaLabel="Modifier" gtTooltip="Modifier">
                    <gds-icon name="pencil" [size]="18" />
                  </gds-button>
                </a>
              }
            </div>
          </ng-template>
        </gds-table>
      </gds-card>

    </div>
  `,
})
export class StudyListComponent implements OnInit {

  private readonly studyService = inject(StudyService);
  
  /** Colonnes du tableau (cellules rendues par les gdsCell du gabarit). */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'studyNumber', header: 'N° étude', sortable: true },
    { field: 'title', header: 'Titre', sortable: true },
    { field: 'acronym', header: 'Acronyme' },
    { field: 'studyType', header: 'Type' },
    { field: 'currentStatus', header: 'Statut' },
    { field: 'principalInvestigator', header: 'Investigateur principal' },
    { field: 'startDate', header: 'Début', sortable: true },
    { field: 'currentEnrollment', header: 'Inclusion', align: 'center' },
    { field: 'isSponsorCusl', header: 'CUSL', align: 'center' },
    { field: 'actions', header: '', align: 'end' },
  ];

  // ─── Options de dropdowns ───────────────────────────────────
  protected readonly studyTypeOptions    = STUDY_TYPE_OPTIONS;
  protected readonly studyStatusOptions  = STUDY_STATUS_OPTIONS;
  protected readonly studyPhaseOptions   = STUDY_PHASE_OPTIONS;
  protected readonly sponsorTypeOptions  = SPONSOR_TYPE_OPTIONS;

  // ─── Permissions RBAC ───────────────────────────────────────
  /** Vrai si l'utilisateur peut créer une étude. */
  protected readonly canCreate = hasAnyRole(
    SystemRole.CTC_PM, SystemRole.CTC_CRA, SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN
  );

  /** Vrai si l'utilisateur peut modifier une étude. */
  protected readonly canEdit = hasAnyRole(
    SystemRole.CTC_PM, SystemRole.CTC_CRA, SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN
  );

  // ─── État réactif (signals) ──────────────────────────────────
  /** Liste des études de la page courante. */
  protected readonly studies       = signal<StudySummaryResponse[]>([]);
  /** Nombre total d'études correspondant aux critères. */
  protected readonly totalRecords  = signal(0);
  /** Indicateur de chargement en cours. */
  protected readonly isLoading     = signal(false);
  /** Critères de recherche courants. */
  protected readonly searchCriteria = signal<StudySearchCriteria>({});
  /** Page courante (0-based). */
  protected readonly currentPage   = signal(0);
  /** Nombre d'éléments par page. */
  protected readonly pageSize      = signal(20);
  /** Tri courant (ex: "studyNumber,asc"). */
  private currentSort = signal<string | undefined>(undefined);

  // ─── Formulaire de recherche (modèle lié via ngModel) ───────
  protected searchForm: Partial<StudySearchCriteria> = {};

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadStudies();
  }

  /**
   * Retourne le libellé français d'un type d'étude.
   *
   * @param type valeur brute de l'enum StudyType
   */
  protected studyTypeLabel(type: string): string {
    return STUDY_TYPE_OPTIONS.find(o => o.value === type)?.label ?? type;
  }

  /**
   * Charge la page d'études depuis l'API en appliquant les critères courants.
   */
  loadStudies(): void {
    this.isLoading.set(true);

    const criteria: StudySearchCriteria = {
      ...this.searchCriteria(),
      page: this.currentPage(),
      size: this.pageSize(),
      sort: this.currentSort() ?? undefined,
    };

    this.studyService.searchStudies(criteria).subscribe({
      next: (page) => {
        this.studies.set(page.content);
        this.totalRecords.set(page.totalElements);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement études', err);
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Déclenche une nouvelle recherche depuis le formulaire de filtres.
   * Remet la pagination à la première page.
   */
  protected onSearch(): void {
    const criteria: StudySearchCriteria = {};
    if (this.searchForm.titleKeyword) criteria.titleKeyword = this.searchForm.titleKeyword;
    if (this.searchForm.acronym)      criteria.acronym      = this.searchForm.acronym;
    if (this.searchForm.ethicsNumber) criteria.ethicsNumber = this.searchForm.ethicsNumber;
    if (this.searchForm.eudractNumber) criteria.eudractNumber = this.searchForm.eudractNumber;
    if (this.searchForm.studyType)    criteria.studyType    = this.searchForm.studyType;
    if (this.searchForm.status)       criteria.status       = this.searchForm.status;
    if (this.searchForm.phase)        criteria.phase        = this.searchForm.phase;
    if (this.searchForm.sponsorType)  criteria.sponsorType  = this.searchForm.sponsorType;
    if (this.searchForm.isSponsorCusl != null) criteria.isSponsorCusl = this.searchForm.isSponsorCusl;

    this.searchCriteria.set(criteria);
    this.currentPage.set(0);
    this.loadStudies();
  }

  /**
   * Réinitialise le formulaire de recherche et recharge la liste.
   */
  protected onReset(): void {
    this.searchForm = {};
    this.searchCriteria.set({});
    this.currentPage.set(0);
    this.currentSort.set(undefined);
    this.loadStudies();
  }

  /**
   * Gère les événements lazy load de le tableau (pagination + tri).
   *
   * @param event événement lazyLoad de gds-table
   */
  protected onLazyLoad(event: GdsTableLazyEvent): void {
    const first = event.first ?? 0;
    const rows = event.rows ?? this.pageSize();
    const page = Math.floor(first / rows);
    this.currentPage.set(page);
    this.pageSize.set(rows);

    if (event.sortField) {
      const direction = event.sortOrder === -1 ? 'desc' : 'asc';
      const field = event.sortField;
      this.currentSort.set(`${field},${direction}`);
    } else {
      this.currentSort.set(undefined);
    }

    this.loadStudies();
  }
}
