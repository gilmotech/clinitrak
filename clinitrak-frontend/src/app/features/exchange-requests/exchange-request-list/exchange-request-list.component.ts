import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  EXCHANGE_STATUS_LABELS, ExchangeRequest, OPINION_VERDICT_LABEL, OpinionVerdict, ExchangeRequestType, ExchangeStatus, REQUEST_TYPE_OPTIONS, TARGET_MODULE_OPTIONS, TargetModule,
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
 * <p>Le serveur renvoie la liste complète du tenant sans filtre ni pagination : filtres (statut, type, module cible, texte)
 * et pagination sont appliqués ici. Les brouillons, invisibles du personnel dans les faits, sont écartés de la liste.
 * Le compteur « À traiter » compte les demandes {@code SUBMITTED} ; un complément reçu sur une demande {@code MORE_INFO}
 * n'est pas identifiable depuis la liste (visible dans le détail).
 */
@Component({
  selector: 'app-exchange-request-list',
  standalone: true,
  imports: [DatePipe, RouterLink, ExchangeStatusTagComponent],
  template: `
    <div class="tw-space-y-4">
      <div class="tw-flex tw-flex-wrap tw-items-start tw-justify-between tw-gap-3">
        <div>
          <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900 dark:tw-text-gray-100">Demandes d'échange</h2>
          <p class="tw-text-sm tw-text-gray-500 tw-mt-1" aria-live="polite">{{ filtered().length }} demande(s)</p>
        </div>
        <button type="button" (click)="showToProcess()"
                class="tw-flex tw-items-center tw-gap-2 tw-px-3 tw-py-2 tw-rounded-lg tw-border tw-border-blue-200 tw-bg-blue-50 tw-text-blue-800 dark:tw-bg-blue-900 dark:tw-text-blue-100 dark:tw-border-blue-700"
                aria-label="Afficher les demandes à traiter">
          <span class="tw-text-sm">À traiter</span>
          <span class="tw-font-bold" data-testid="to-process-count">{{ toProcessCount() }}</span>
        </button>
      </div>

      <div class="tw-grid tw-gap-3 sm:tw-grid-cols-2 lg:tw-grid-cols-6" role="search">
        <div>
          <label for="xr-text" class="tw-block tw-text-xs tw-text-gray-500 tw-mb-1">Recherche</label>
          <input id="xr-text" type="search" [value]="text()" (input)="setText($any($event.target).value)"
                 placeholder="Titre, demandeur, référence…"
                 class="tw-w-full tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm dark:tw-bg-gray-800 dark:tw-text-gray-100" />
        </div>
        <div>
          <label for="xr-status" class="tw-block tw-text-xs tw-text-gray-500 tw-mb-1">Statut</label>
          <select id="xr-status" [value]="status()" (change)="setStatus($any($event.target).value)"
                  class="tw-w-full tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm dark:tw-bg-gray-800 dark:tw-text-gray-100">
            <option value="">Tous les statuts</option>
            @for (s of statusOptions; track s.value) { <option [value]="s.value">{{ s.label }}</option> }
          </select>
        </div>
        <div>
          <label for="xr-type" class="tw-block tw-text-xs tw-text-gray-500 tw-mb-1">Type</label>
          <select id="xr-type" [value]="type()" (change)="setType($any($event.target).value)"
                  class="tw-w-full tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm dark:tw-bg-gray-800 dark:tw-text-gray-100">
            <option value="">Tous les types</option>
            @for (t of typeOptions; track t.value) { <option [value]="t.value">{{ t.label }}</option> }
          </select>
        </div>
        <div class="tw-flex tw-items-end">
          <label class="tw-flex tw-items-center tw-gap-2 tw-text-sm">
            <input type="checkbox" [checked]="mineOnly()" (change)="setMine($any($event.target).checked)" data-testid="mine-filter" />
            Mes demandes
          </label>
        </div>
        <div>
          <label for="xr-entity" class="tw-block tw-text-xs tw-text-gray-500 tw-mb-1">Entité</label>
          <select id="xr-entity" [value]="entity()" (change)="setEntity($any($event.target).value)"
                  class="tw-w-full tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm dark:tw-bg-gray-800 dark:tw-text-gray-100">
            <option value="">Toutes les entités</option>
            @for (e of entityOptions(); track e.value) { <option [value]="e.value">{{ e.label }}</option> }
          </select>
        </div>
        <div>
          <label for="xr-module" class="tw-block tw-text-xs tw-text-gray-500 tw-mb-1">Module cible</label>
          <select id="xr-module" [value]="module()" (change)="setModule($any($event.target).value)"
                  class="tw-w-full tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm dark:tw-bg-gray-800 dark:tw-text-gray-100">
            <option value="">Tous les modules</option>
            @for (m of moduleOptions; track m.value) { <option [value]="m.value">{{ m.value }}</option> }
          </select>
        </div>
      </div>

      @if (error()) {
        <div class="tw-p-3 tw-rounded tw-bg-red-50 tw-text-red-700 tw-text-sm tw-flex tw-items-center tw-justify-between" role="alert">
          <span>{{ error() }}</span>
          <button type="button" class="tw-underline" (click)="load()">Réessayer</button>
        </div>
      }

      @if (loading()) {
        <p class="tw-text-sm tw-text-gray-500" role="status">Chargement des demandes…</p>
      } @else if (!error()) {
        @if (filtered().length === 0) {
          <p class="tw-text-sm tw-text-gray-500 tw-py-8 tw-text-center" data-testid="empty">
            {{ hasFilter() ? 'Aucune demande ne correspond aux filtres.' : 'Aucune demande d’échange reçue pour le moment.' }}
          </p>
        } @else {
          <div class="tw-overflow-x-auto tw-bg-white dark:tw-bg-gray-800 tw-rounded-xl tw-border tw-border-gray-100 dark:tw-border-gray-700">
            <table class="tw-w-full tw-text-sm">
              <caption class="tw-sr-only">Demandes d'échange reçues</caption>
              <thead>
                <tr class="tw-text-left tw-text-xs tw-uppercase tw-text-gray-500">
                  <th scope="col" class="tw-p-3">Référence</th>
                  <th scope="col" class="tw-p-3">Type</th>
                  <th scope="col" class="tw-p-3">Objet</th>
                  <th scope="col" class="tw-p-3">Demandeur</th>
                  <th scope="col" class="tw-p-3">Entité</th>
                  <th scope="col" class="tw-p-3">Propriétaire</th>
                  <th scope="col" class="tw-p-3">Avis</th>
                  <th scope="col" class="tw-p-3">Statut</th>
                  <th scope="col" class="tw-p-3">Soumise le</th>
                  <th scope="col" class="tw-p-3">Étude liée</th>
                </tr>
              </thead>
              <tbody>
                @for (r of pageItems(); track r.id) {
                  <tr class="tw-border-t tw-border-gray-100 dark:tw-border-gray-700">
                    <td class="tw-p-3 tw-font-mono">
                      <a [routerLink]="['/exchange-requests', r.id]" class="tw-text-blue-700 dark:tw-text-blue-300 tw-underline">{{ reference(r.id) }}</a>
                    </td>
                    <td class="tw-p-3">{{ r.requestTypeLabel }}</td>
                    <td class="tw-p-3">{{ r.title }}</td>
                    <td class="tw-p-3">{{ r.externalUserName }}</td>
                    <td class="tw-p-3" data-testid="entity-cell">{{ r.destinationLabel || r.targetModule }}</td>
                    <td class="tw-p-3">{{ r.assignedToName || '—' }}</td>
                    <td class="tw-p-3" data-testid="opinion-cell">
                      @if (r.latestOpinionVerdict) {
                        <span class="tw-inline-flex tw-items-center tw-gap-1 tw-px-2 tw-py-0.5 tw-rounded-full tw-text-xs tw-bg-gray-100 dark:tw-bg-gray-700">
                          {{ verdictLabel(r.latestOpinionVerdict) }} ({{ r.opinionsCount ?? 1 }})</span>
                      } @else { — }
                    </td>
                    <td class="tw-p-3"><app-exchange-status-tag [status]="r.status" /></td>
                    <td class="tw-p-3">{{ r.submissionDate ? (r.submissionDate | date:'dd/MM/yyyy') : '—' }}</td>
                    <td class="tw-p-3">
                      @if (r.internalStudyId) {
                        <a [routerLink]="['/studies', r.internalStudyId]" class="tw-text-blue-700 dark:tw-text-blue-300 tw-underline">Voir l'étude</a>
                      } @else { — }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <nav class="tw-flex tw-items-center tw-justify-between tw-text-sm" aria-label="Pagination">
            <span>Page {{ page() + 1 }} sur {{ pageCount() }}</span>
            <span class="tw-flex tw-gap-2">
              <button type="button" class="tw-px-3 tw-py-1 tw-border tw-rounded disabled:tw-opacity-50" [disabled]="page() === 0" (click)="goTo(page() - 1)">Précédent</button>
              <button type="button" class="tw-px-3 tw-py-1 tw-border tw-rounded disabled:tw-opacity-50" [disabled]="page() + 1 >= pageCount()" (click)="goTo(page() + 1)">Suivant</button>
            </span>
          </nav>
        }
      }
    </div>
  `,
})
export class ExchangeRequestListComponent implements OnInit {
  private readonly api = inject(ExchangeRequestsService);

  protected readonly statusOptions = (Object.keys(EXCHANGE_STATUS_LABELS) as ExchangeStatus[])
    .filter(s => s !== ExchangeStatus.DRAFT).map(s => ({ value: s, label: EXCHANGE_STATUS_LABELS[s] }));
  protected readonly typeOptions = REQUEST_TYPE_OPTIONS;
  protected readonly moduleOptions = TARGET_MODULE_OPTIONS;
  protected readonly reference = exchangeReference;

  /** @param v verdict @returns son libellé français */
  protected verdictLabel(v: OpinionVerdict): string { return OPINION_VERDICT_LABEL[v]; }

  /** Demandes chargées (hors brouillons). */
  readonly requests = signal<ExchangeRequest[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly text = signal('');
  readonly status = signal<ExchangeStatus | ''>('');
  readonly type = signal<ExchangeRequestType | ''>('');
  readonly module = signal<TargetModule | ''>('');
  readonly page = signal(0);
  /** Ne montre que les demandes dont l'utilisateur courant est propriétaire. */
  readonly mineOnly = signal(false);
  /** Code de l'entité filtrée ('' = toutes). */
  readonly entity = signal('');
  /** Entités présentes dans les demandes chargées (code → libellé), pour le filtre. */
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
  readonly hasFilter = computed(() => !!(this.text() || this.mineOnly() || this.entity() || this.status() || this.type() || this.module()));

  /** Demandes correspondant aux filtres, plus récentes d'abord. */
  readonly filtered = computed(() => {
    const q = this.text().trim().toLowerCase();
    return this.requests()
      .filter(r => (!this.status() || r.status === this.status())
        && (!this.mineOnly() || (!!r.assignedTo && r.assignedTo === currentUser()?.id))
        && (!this.entity() || (r.destination ?? r.targetModule) === this.entity())
        && (!this.type() || r.requestType === this.type())
        && (!this.module() || r.targetModule === this.module())
        && (!q || [r.title, r.externalUserName, r.description ?? '', exchangeReference(r.id)].some(v => v.toLowerCase().includes(q))))
      .sort((a, b) => (b.submissionDate ?? b.createdAt ?? '').localeCompare(a.submissionDate ?? a.createdAt ?? ''));
  });

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filtered().length / EXCHANGE_LIST_PAGE_SIZE)));
  readonly pageItems = computed(() => {
    const start = Math.min(this.page(), this.pageCount() - 1) * EXCHANGE_LIST_PAGE_SIZE;
    return this.filtered().slice(start, start + EXCHANGE_LIST_PAGE_SIZE);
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
          ? 'Accès refusé : cet écran est réservé au personnel CTC et du comité d’éthique.'
          : 'Impossible de charger les demandes d’échange.');
      },
    });
  }

  /** Filtre sur le texte et revient à la première page. */
  setText(v: string): void { this.text.set(v); this.page.set(0); }
  /** Active ou non le filtre « Mes demandes ». */
  setMine(v: boolean): void { this.mineOnly.set(v); this.page.set(0); }
  /** Filtre sur l'entité destinataire. */
  setEntity(v: string): void { this.entity.set(v); this.page.set(0); }
  /** Filtre sur le statut. */
  setStatus(v: string): void { this.status.set(v as ExchangeStatus | ''); this.page.set(0); }
  /** Filtre sur le type. */
  setType(v: string): void { this.type.set(v as ExchangeRequestType | ''); this.page.set(0); }
  /** Filtre sur le module cible. */
  setModule(v: string): void { this.module.set(v as TargetModule | ''); this.page.set(0); }
  /** Filtre les demandes à traiter. */
  showToProcess(): void { this.setText(''); this.setType(''); this.setModule(''); this.setStatus(ExchangeStatus.SUBMITTED); }
  /** Va à la page demandée. */
  goTo(p: number): void { this.page.set(Math.max(0, Math.min(p, this.pageCount() - 1))); }
}
