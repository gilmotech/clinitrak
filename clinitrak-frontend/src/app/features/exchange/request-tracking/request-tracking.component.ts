import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { SlicePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { GdsBadge, GdsButton, GdsCard, GdsIcon, GdsIconName } from '@gilmotech/design-system';
import { GtPageHeader, GtSpinner } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { ExchangeService } from '../../../core/services/exchange.service';
import {
  EXCHANGE_STATUS_SEVERITY,
  BadgeSeverity,
  ExchangeRequest,
  ExchangeStatus,
} from '../../../core/models/exchange.model';

/** Entrée pour la chronologie du statut d'une demande. */
interface StatusTimelineEntry {
  status: string;
  date: string | undefined;
  icon: GdsIconName;
  /** Classes Tailwind (jetons du thème) de la pastille. */
  markerClass: string;
}

/**
 * Composant de suivi des demandes Exchange.
 *
 * <p>Affiche la liste des demandes de l'utilisateur connecté avec leur statut.
 * En sélectionnant une demande, l'utilisateur peut voir la chronologie de statuts
 * et accéder à la messagerie associée.
 *
 * <p>Pas d'équivalent de p-timeline dans le design system : liste ordonnée Tailwind.
 */
@Component({
  selector: 'app-request-tracking',
  standalone: true,
  imports: [
    SlicePipe, RouterLink, GdsBadge, GdsButton, GdsCard, GdsIcon, GtPageHeader, GtSpinner, GdsTable, GdsTableCell,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="min-h-screen bg-canvas p-6">
      <div class="mx-auto flex max-w-6xl flex-col gap-6">

        <!-- En-tête -->
        <div>
          <a routerLink="/exchange" class="text-sm text-brand-700 hover:underline">&larr; Accueil Exchange</a>
          <gt-page-header heading="Mes demandes" subtitle="Suivez l'avancement de vos soumissions">
            <a routerLink="/exchange/submit" class="no-underline">
              <gds-button>
                <gds-icon gdsIconLeading name="plus" [size]="18" />
                Nouvelle demande
              </gds-button>
            </a>
          </gt-page-header>
        </div>

        <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">

          <!-- Liste des demandes -->
          <div class="lg:col-span-2">
            <gds-card variant="outlined" padding="p-0 overflow-x-auto">
              @if (isLoading()) {
                <div class="flex flex-col items-center gap-2 py-8 text-ink-faint">
                  <gt-spinner />
                  <p class="m-0">Chargement des demandes...</p>
                </div>
              } @else if (requests().length === 0) {
                <div class="py-12 text-center">
                  <gds-icon name="inbox" [size]="48" class="mb-4 text-ink-faint" aria-hidden="true" />
                  <p class="m-0 mb-4 text-ink-soft">Aucune demande pour le moment</p>
                  <a routerLink="/exchange/submit" class="no-underline">
                    <gds-button>Soumettre une première demande</gds-button>
                  </a>
                </div>
              } @else {
                <gds-table
                  [value]="requests()"
                  [columns]="columns"
                  dataKey="id"
                  paginator
                  [rows]="10"
                  [rowsPerPageOptions]="[10, 25, 50]"
                  size="sm"
                  rowClickable
                  [rowClass]="rowClass"
                  ariaLabel="Liste de mes demandes"
                  emptyMessage="Aucune demande."
                  rowsPerPageLabel="Lignes par page"
                  paginationLabel="Pagination"
                  firstPageLabel="Première page"
                  previousPageLabel="Page précédente"
                  nextPageLabel="Page suivante"
                  lastPageLabel="Dernière page"
                  pageLinkLabel="Page {page}"
                  currentPageReportTemplate="{first} – {last} sur {totalRecords}"
                  (rowClick)="onRowSelect($event)"
                >
                  <ng-template gdsCell="title" let-req="row">
                    <span class="block max-w-xs truncate font-medium text-ink">{{ req.title }}</span>
                  </ng-template>
                  <ng-template gdsCell="statusLabel" let-req="row">
                    <gds-badge [variant]="getStatusSeverity(req.status)" dot>{{ req.statusLabel }}</gds-badge>
                  </ng-template>
                  <ng-template gdsCell="createdAt" let-req="row">
                    <span class="text-xs text-ink-faint">{{ req.createdAt | slice:0:10 }}</span>
                  </ng-template>
                  <ng-template gdsCell="actions" let-req="row">
                    <a [routerLink]="['/exchange/messages', req.id]" class="no-underline">
                      <gds-button variant="secondary" size="sm" iconOnly ariaLabel="Ouvrir la messagerie">
                        <gds-icon name="message-square" [size]="16" />
                      </gds-button>
                    </a>
                  </ng-template>
                </gds-table>
              }
            </gds-card>
          </div>

          <!-- Détail / Chronologie -->
          <div>
            @if (selectedRequest(); as sel) {
              <gds-card variant="outlined" padding="p-5">
                <h2 class="m-0 mb-4 text-lg font-semibold text-ink">Détail — {{ sel.title | slice:0:30 }}</h2>

                <!-- Statut courant -->
                <div class="mb-4">
                  <p class="m-0 mb-1 text-xs text-ink-faint">Statut actuel</p>
                  <gds-badge [variant]="getStatusSeverity(sel.status)" dot>{{ sel.statusLabel }}</gds-badge>
                </div>

                <!-- Infos -->
                <div class="mb-4 flex flex-col gap-2 text-sm">
                  <div class="flex justify-between">
                    <span class="text-ink-faint">Module :</span>
                    <span class="font-medium text-ink">{{ sel.targetModuleLabel }}</span>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-ink-faint">Type :</span>
                    <span class="font-medium text-ink">{{ sel.requestTypeLabel }}</span>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-ink-faint">Documents :</span>
                    <span class="font-medium text-ink">{{ sel.documents.length }}</span>
                  </div>
                </div>

                <!-- Chronologie des statuts -->
                <p class="m-0 mb-3 text-xs font-semibold uppercase text-ink-faint">Historique</p>
                <ol class="m-0 mb-4 list-none p-0">
                  @for (entry of buildTimeline(sel); track entry.status; let last = $last) {
                    <li class="relative flex gap-3 pb-4 text-xs">
                      @if (!last) {
                        <span class="absolute bottom-0 left-3 top-6 -ml-px w-px bg-border" aria-hidden="true"></span>
                      }
                      <span
                        class="relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full"
                        [class]="entry.markerClass"
                      >
                        <gds-icon [name]="entry.icon" [size]="14" aria-hidden="true" />
                      </span>
                      <div>
                        <p class="m-0 font-medium text-ink">{{ entry.status }}</p>
                        @if (entry.date) {
                          <p class="m-0 text-ink-faint">{{ entry.date | slice:0:10 }}</p>
                        }
                      </div>
                    </li>
                  }
                </ol>

                <!-- Lien messagerie -->
                <a [routerLink]="['/exchange/messages', sel.id]" class="block no-underline">
                  <gds-button variant="secondary" block>
                    <gds-icon gdsIconLeading name="message-square" [size]="18" />
                    Ouvrir la messagerie
                  </gds-button>
                </a>
              </gds-card>
            } @else {
              <gds-card variant="outlined" padding="p-5">
                <div class="py-8 text-center text-ink-faint">
                  <gds-icon name="eye" [size]="32" class="mb-2" aria-hidden="true" />
                  <p class="m-0 text-sm">Sélectionnez une demande<br>pour voir son détail</p>
                </div>
              </gds-card>
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class RequestTrackingComponent implements OnInit {

  private readonly exchangeService = inject(ExchangeService);
  private readonly route = inject(ActivatedRoute);

  /** Liste des demandes de l'utilisateur. */
  protected readonly requests = signal<ExchangeRequest[]>([]);

  /** Demande sélectionnée pour l'affichage du détail. */
  protected readonly selectedRequest = signal<ExchangeRequest | null>(null);

  /** Colonnes du tableau des demandes. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'title', header: 'Titre' },
    { field: 'targetModuleLabel', header: 'Module' },
    { field: 'requestTypeLabel', header: 'Type' },
    { field: 'statusLabel', header: 'Statut' },
    { field: 'createdAt', header: 'Date' },
    { field: 'actions', header: '', align: 'end' },
  ];

  /** Surligne la ligne de la demande sélectionnée. */
  protected readonly rowClass = (row: ExchangeRequest): string =>
    this.selectedRequest()?.id === row.id ? 'bg-brand-50' : '';

  /** Indique si le chargement est en cours. */
  protected readonly isLoading = signal(false);

  /** Variante de badge par statut. */
  protected getStatusSeverity(status: ExchangeStatus): BadgeSeverity {
    return EXCHANGE_STATUS_SEVERITY[status] ?? 'neutral';
  }

  /** Charge les demandes et présélectionne si un ID est fourni en route param. */
  ngOnInit(): void {
    this.isLoading.set(true);
    this.exchangeService.getMyRequests().subscribe({
      next: (reqs) => {
        this.requests.set(reqs);
        this.isLoading.set(false);

        // Présélection via param de route
        const id = this.route.snapshot.paramMap.get('id');
        if (id) {
          const found = reqs.find(r => r.id === id);
          if (found) {
            this.selectedRequest.set(found);
          }
        }
      },
      error: () => this.isLoading.set(false),
    });
  }

  /**
   * Sélectionne une demande au clic sur une ligne de tableau.
   *
   * @param row Ligne cliquée
   */
  protected onRowSelect(row: ExchangeRequest): void {
    this.selectedRequest.set(row);
  }

  /**
   * Construit les entrées de la timeline pour une demande.
   *
   * @param req La demande Exchange
   * @returns Entrées de la chronologie
   */
  protected buildTimeline(req: ExchangeRequest): StatusTimelineEntry[] {
    const neutral = 'bg-muted text-ink-soft border border-border';
    const info = 'bg-accent-blue-soft text-accent-blue';
    const warn = 'bg-accent-amber-soft text-accent-amber';
    const entries: StatusTimelineEntry[] = [
      { status: 'Créée',              date: req.createdAt,      icon: 'plus',        markerClass: neutral },
      { status: 'Soumise',            date: req.submissionDate, icon: 'arrow-right', markerClass: info },
      { status: 'En cours d\'examen', date: undefined,          icon: 'search',      markerClass: warn },
    ];

    if (req.status === ExchangeStatus.ACCEPTED) {
      entries.push({ status: 'Acceptée', date: undefined, icon: 'check', markerClass: 'bg-accent-green-soft text-accent-green' });
    } else if (req.status === ExchangeStatus.REJECTED) {
      entries.push({ status: 'Refusée', date: undefined, icon: 'x', markerClass: 'bg-accent-red-soft text-accent-red' });
    } else if (req.status === ExchangeStatus.MORE_INFO) {
      entries.push({ status: 'Informations demandées', date: undefined, icon: 'circle-help', markerClass: warn });
    }

    return entries.filter(e => e.date || req.status !== ExchangeStatus.DRAFT);
  }
}
