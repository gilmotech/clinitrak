import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { GdsBadge, GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsSelect } from '@gilmotech/design-system';
import { GtAlert, GtPageHeader } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import {
  EXCHANGE_STATUS_LABELS, ExchangeRequest, ExchangeRequestType, ExchangeStatus, OPINION_VERDICT_LABEL, OpinionVerdict,
  REQUEST_TYPE_OPTIONS,
} from '../../../core/models/exchange.model';
import { ExchangeRequestsService } from '../../../core/services/exchange-requests.service';
import { currentUser } from '../../../core/store/auth.store';
import { ExchangeStatusTagComponent } from '../exchange-status-tag.component';

/** Taille de page de la liste. */
export const EXCHANGE_LIST_PAGE_SIZE = 10;

/**
 * Référence lisible d'une demande (le serveur n'en attribue pas) : « DE- » suivi des 8 premiers caractères de l'identifiant.
 *
 * @param id identifiant de la demande
 * @returns la référence en majuscules
 */
export function exchangeReference(id: string): string {
  return 'DE-' + id.replace(/-/g, '').slice(0, 8).toUpperCase();
}

/**
 * Liste du personnel des demandes d'échange déposées par les sponsors.
 *
 * <p>Le serveur renvoie la liste des demandes visibles de l'appelant sans filtre ni pagination : filtres (statut, type,
 * entité, « Mes demandes », texte) et pagination ({@code gds-table}) sont appliqués ici. Les brouillons sont écartés.
 * Le compteur « À traiter » compte les demandes {@code SUBMITTED}.
 */
@Component({
  selector: 'app-exchange-request-list',
  standalone: true,
  imports: [
    DatePipe, FormsModule, RouterLink, GdsBadge, GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsSelect,
    GdsTable, GdsTableCell, GtAlert, GtPageHeader, ExchangeStatusTagComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">
      <gt-page-header heading="Demandes d'échange" [subtitle]="filtered().length + ' demande(s)'">
        <gds-button variant="secondary" (click)="showToProcess()" ariaLabel="Afficher les demandes à traiter">
          <gds-icon gdsIconLeading name="inbox" [size]="18" />
          À traiter
          <gds-badge variant="info" data-testid="to-process-count">{{ toProcessCount() }}</gds-badge>
        </gds-button>
      </gt-page-header>

      <gds-card variant="outlined" padding="p-5">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" role="search">
          <gds-input
            type="search" label="Recherche" placeholder="Titre, demandeur, référence…"
            [ngModel]="text()" (ngModelChange)="setText($event)"
          />
          <gds-select
            label="Statut" [options]="statusOptions" optionLabel="label" optionValue="value"
            placeholder="Tous les statuts" clearable clearLabel="Effacer le filtre"
            [ngModel]="status()" (ngModelChange)="setStatus($event)"
          />
          <gds-select
            label="Type" [options]="typeOptions" optionLabel="label" optionValue="value"
            placeholder="Tous les types" clearable clearLabel="Effacer le filtre"
            [ngModel]="type()" (ngModelChange)="setType($event)"
          />
          <gds-select
            label="Entité" [options]="entityOptions()" optionLabel="label" optionValue="value"
            placeholder="Toutes les entités" clearable clearLabel="Effacer le filtre"
            [ngModel]="entity()" (ngModelChange)="setEntity($event)"
          />
          <div class="flex items-end pb-2" data-testid="mine-filter-wrap">
            <gds-checkbox label="Mes demandes" [ngModel]="mineOnly()" (ngModelChange)="setMine($event)" data-testid="mine-filter" />
          </div>
        </div>
      </gds-card>

      @if (error()) {
        <gt-alert variant="danger">
          {{ error() }}
          <gds-button variant="secondary" size="sm" (click)="load()">Réessayer</gds-button>
        </gt-alert>
      }

      @if (!error()) {
        <gds-card variant="outlined" padding="p-0 overflow-x-auto">
          <gds-table
            [value]="filtered()"
            [columns]="columns"
            [loading]="loading()"
            dataKey="id"
            paginator
            [rows]="pageSize"
            size="sm"
            rowClickable
            ariaLabel="Demandes d'échange reçues"
            [emptyMessage]="hasFilter() ? 'Aucune demande ne correspond aux filtres.' : 'Aucune demande d’échange reçue pour le moment.'"
            rowsPerPageLabel="Lignes par page"
            paginationLabel="Pagination"
            firstPageLabel="Première page"
            previousPageLabel="Page précédente"
            nextPageLabel="Page suivante"
            lastPageLabel="Dernière page"
            pageLinkLabel="Page {page}"
            currentPageReportTemplate="{first} – {last} sur {totalRecords}"
            (rowClick)="open($event)"
          >
            <ng-template gdsCell="reference" let-r="row">
              <a [routerLink]="['/exchange-requests', r.id]" class="font-mono text-brand-700 underline" (click)="$event.stopPropagation()">{{ reference(r.id) }}</a>
            </ng-template>
            <ng-template gdsCell="destination" let-r="row">
              <span data-testid="entity-cell">{{ r.destinationLabel || r.targetModule }}</span>
            </ng-template>
            <ng-template gdsCell="owner" let-r="row">
              <span data-testid="owner-cell">{{ r.assignedToName || '—' }}</span>
            </ng-template>
            <ng-template gdsCell="opinion" let-r="row">
              <span data-testid="opinion-cell">
                @if (r.latestOpinionVerdict) {
                  <gds-badge variant="neutral">{{ verdictLabel(r.latestOpinionVerdict) }} ({{ r.opinionsCount ?? 1 }})</gds-badge>
                } @else { — }
              </span>
            </ng-template>
            <ng-template gdsCell="status" let-r="row">
              <app-exchange-status-tag [status]="r.status" />
            </ng-template>
            <ng-template gdsCell="submissionDate" let-r="row">
              {{ r.submissionDate ? (r.submissionDate | date:'dd/MM/yyyy') : '—' }}
            </ng-template>
            <ng-template gdsCell="study" let-r="row">
              @if (r.internalStudyId) {
                <a [routerLink]="['/studies', r.internalStudyId]" class="text-brand-700 underline" (click)="$event.stopPropagation()">Voir l'étude</a>
              } @else { — }
            </ng-template>
          </gds-table>
        </gds-card>
      }
    </div>
  `,
})
export class ExchangeRequestListComponent implements OnInit {
  private readonly api = inject(ExchangeRequestsService);
  private readonly router = inject(Router);

  protected readonly pageSize = EXCHANGE_LIST_PAGE_SIZE;
  protected readonly statusOptions = (Object.keys(EXCHANGE_STATUS_LABELS) as ExchangeStatus[])
    .filter(s => s !== ExchangeStatus.DRAFT).map(s => ({ value: s, label: EXCHANGE_STATUS_LABELS[s] }));
  protected readonly typeOptions = REQUEST_TYPE_OPTIONS;
  protected readonly reference = exchangeReference;

  /** Colonnes du tableau. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'reference', header: 'Référence' },
    { field: 'requestTypeLabel', header: 'Type' },
    { field: 'title', header: 'Objet' },
    { field: 'externalUserName', header: 'Demandeur' },
    { field: 'destination', header: 'Entité' },
    { field: 'owner', header: 'Propriétaire' },
    { field: 'opinion', header: 'Avis' },
    { field: 'status', header: 'Statut' },
    { field: 'submissionDate', header: 'Soumise le' },
    { field: 'study', header: 'Étude liée' },
  ];

  /** @param v verdict @returns son libellé français */
  protected verdictLabel(v: OpinionVerdict): string { return OPINION_VERDICT_LABEL[v]; }

  /** Demandes chargées (hors brouillons). */
  readonly requests = signal<ExchangeRequest[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly text = signal('');
  readonly status = signal<ExchangeStatus | ''>('');
  readonly type = signal<ExchangeRequestType | ''>('');
  /** Ne montre que les demandes dont l'utilisateur courant est propriétaire. */
  readonly mineOnly = signal(false);
  /** Code de l'entité filtrée ('' = toutes). */
  readonly entity = signal('');
  /** Entités présentes dans les demandes chargées (code, libellé), pour le filtre. */
  readonly entityOptions = computed(() => {
    const seen = new Map<string, string>();
    for (const r of this.requests()) {
      const code = r.destination ?? r.targetModule;
      if (!seen.has(code)) { seen.set(code, r.destinationLabel || r.targetModule); }
    }
    return [...seen].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  });

  /** Demandes à traiter (soumises, pas encore prises en charge). */
  readonly toProcessCount = computed(() => this.requests().filter(r => r.status === ExchangeStatus.SUBMITTED).length);
  readonly hasFilter = computed(() => !!(this.text() || this.mineOnly() || this.entity() || this.status() || this.type()));

  /** Demandes correspondant aux filtres, plus récentes d'abord. */
  readonly filtered = computed(() => {
    const q = this.text().trim().toLowerCase();
    return this.requests()
      .filter(r => (!this.status() || r.status === this.status())
        && (!this.mineOnly() || (!!r.assignedTo && r.assignedTo === currentUser()?.id))
        && (!this.entity() || (r.destination ?? r.targetModule) === this.entity())
        && (!this.type() || r.requestType === this.type())
        && (!q || [r.title, r.externalUserName, r.description ?? '', exchangeReference(r.id)].some(v => v.toLowerCase().includes(q))))
      .sort((a, b) => (b.submissionDate ?? b.createdAt ?? '').localeCompare(a.submissionDate ?? a.createdAt ?? ''));
  });

  ngOnInit(): void { this.load(); }

  /** Charge (ou recharge) la liste. */
  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.list().subscribe({
      next: all => { this.requests.set(all.filter(r => r.status !== ExchangeStatus.DRAFT)); this.loading.set(false); },
      error: e => {
        this.loading.set(false);
        this.error.set(e?.status === 403
          ? 'Accès refusé : cet écran est réservé au personnel destinataire des demandes d’échange.'
          : 'Impossible de charger les demandes d’échange.');
      },
    });
  }

  /** Filtre sur le texte. */
  setText(v: string | null): void { this.text.set(v ?? ''); }
  /** Active ou non le filtre « Mes demandes ». */
  setMine(v: boolean): void { this.mineOnly.set(!!v); }
  /** Filtre sur l'entité destinataire. */
  setEntity(v: string | null): void { this.entity.set(v ?? ''); }
  /** Filtre sur le statut. */
  setStatus(v: string | null): void { this.status.set((v ?? '') as ExchangeStatus | ''); }
  /** Filtre sur le type. */
  setType(v: string | null): void { this.type.set((v ?? '') as ExchangeRequestType | ''); }
  /** Filtre les demandes à traiter. */
  showToProcess(): void { this.setText(''); this.setType(''); this.setEntity(''); this.setStatus(ExchangeStatus.SUBMITTED); }

  /** Ouvre le détail d'une demande au clic sur sa ligne. */
  protected open(row: ExchangeRequest): void { void this.router.navigate(['/exchange-requests', row.id]); }
}
