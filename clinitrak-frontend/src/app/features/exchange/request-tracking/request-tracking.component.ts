import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { SlicePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { GdsBadge, GdsButton, GdsCard, GdsIcon, GdsIconName, GdsTimeline, GdsTimelineItem } from '@gilmotech/design-system';
import { GtPageHeader, GtSpinner } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { ExchangeService } from '../../../core/services/exchange.service';
import {
  EXCHANGE_STATUS_SEVERITY,
  BadgeSeverity,
  ExchangeRequest,
  ExchangeStatus,
} from '../../../core/models/exchange.model';
import { RequestCustomFieldsComponent } from '../request-custom-fields/request-custom-fields.component';

/**
 * Composant de suivi des demandes Exchange.
 *
 * <p>Affiche la liste des demandes de l'utilisateur connecté avec leur statut.
 * En sélectionnant une demande, l'utilisateur peut voir la chronologie de statuts
 * et accéder à la messagerie associée.
 *
 * <p>Chronologie par {@code gds-timeline}.
 */
@Component({
  selector: 'app-request-tracking',
  standalone: true,
  imports: [
    SlicePipe, RouterLink, GdsBadge, GdsButton, GdsCard, GdsIcon, GdsTimeline, GtPageHeader, GtSpinner, GdsTable, GdsTableCell,
    RequestCustomFieldsComponent,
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
              } @else if (loadError()) {
                <div class="py-8 text-center" data-testid="tracking-error">
                  <p class="m-0 mb-3 text-accent-red">{{ loadError() }}</p>
                  <a routerLink="/exchange/login" class="no-underline"><gds-button variant="secondary">Se connecter</gds-button></a>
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
                  <ng-template gdsCell="destination" let-req="row">
                    <span class="text-ink-soft">{{ req.destinationLabel || req.targetModuleLabel }}</span>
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
                    <span class="text-ink-faint">Entité :</span>
                    <span class="font-medium text-ink" data-testid="destination">{{ sel.destinationLabel || sel.targetModuleLabel }}</span>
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

                @if (sel.assignedToName) {
                  <p class="m-0 mb-4 text-sm text-ink" data-testid="contact">
                    Votre interlocuteur : <span class="font-medium">{{ sel.assignedToName }}</span>
                    — <a [routerLink]="['/exchange/messages', sel.id]" class="text-brand-700 underline">lui écrire</a>
                  </p>
                }

                @if (sel.committeeOpinionReceived) {
                  <p class="m-0 mb-4 flex items-center gap-2 text-sm text-accent-green" data-testid="opinion-received">
                    <gds-icon name="check" [size]="16" aria-hidden="true" /> Le comité d'éthique a rendu son avis
                  </p>
                }

                <app-request-custom-fields [requestId]="sel.id" [status]="sel.status" />

                <!-- Chronologie des statuts -->
                <p class="m-0 mb-3 text-xs font-semibold uppercase text-ink-faint">Historique</p>
                <gds-timeline class="mb-4 block" ariaLabel="Historique de la demande" [items]="buildTimeline(sel)" />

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
    { field: 'destination', header: 'Entité' },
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

  /** Message d'erreur de chargement (session expirée ou service indisponible). */
  protected readonly loadError = signal('');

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
      error: (err: { status?: number }) => {
        this.isLoading.set(false);
        this.loadError.set(err.status === 401 || err.status === 403
          ? 'Votre session a expiré ou vous n\'êtes pas connecté. Connectez-vous pour voir vos demandes.'
          : 'Impossible de charger vos demandes pour le moment.');
      },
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
  protected buildTimeline(req: ExchangeRequest): GdsTimelineItem[] {
    const entries: (GdsTimelineItem & { shown: boolean })[] = [
      { title: 'Créée', time: this.day(req.createdAt), icon: 'plus', tone: 'neutral', shown: true },
      { title: 'Soumise', time: this.day(req.submissionDate), icon: 'send', tone: 'blue', shown: !!req.submissionDate || req.status !== ExchangeStatus.DRAFT },
      { title: 'En cours d\'examen', icon: 'search', tone: 'amber', shown: req.status !== ExchangeStatus.DRAFT },
    ];
    if (req.status === ExchangeStatus.ACCEPTED) {
      entries.push({ title: 'Acceptée', icon: 'check', tone: 'green', shown: true });
    } else if (req.status === ExchangeStatus.REJECTED) {
      entries.push({ title: 'Refusée', icon: 'x', tone: 'red', shown: true });
    } else if (req.status === ExchangeStatus.MORE_INFO) {
      entries.push({ title: 'Informations demandées', icon: 'circle-help', tone: 'amber', shown: true });
    }
    return entries.filter(e => e.shown).map(({ shown, ...item }) => { void shown; return item; });
  }

  /** @param iso date ISO @returns la partie jour (aaaa-mm-jj) ou undefined */
  private day(iso: string | undefined): string | undefined {
    return iso ? iso.slice(0, 10) : undefined;
  }
}
