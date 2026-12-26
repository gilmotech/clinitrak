import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DESTINATION_CTC, ExchangeDestinationAdmin } from '../../../core/models/exchange.model';
import { SYSTEM_ROLE_LABEL, SystemRole } from '../../../core/models/user.model';
import { ExchangeDestinationsAdminService } from '../../../core/services/exchange-destinations-admin.service';

/** Rôles que le serveur accepte comme destinataires d'une entité (SUPER_ADMIN, ADMIN_TENANT et EXTERNAL sont refusés). */
export const DESTINATION_RECIPIENT_ROLES: SystemRole[] = [
  SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.CE_MEMBER, SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR,
  SystemRole.CTC_DESK, SystemRole.CTC_CRA, SystemRole.CTC_PM, SystemRole.CTC_COFI, SystemRole.PHARMACIST, SystemRole.INVESTIGATOR,
];

/** Format du code d'une entité (immuable après création). */
export const DESTINATION_CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,49}$/;

/** Brouillon du formulaire de création ou de modification. */
interface DestinationDraft {
  id: string | null;
  code: string;
  label: string;
  description: string;
  recipientRoles: string[];
  sortOrder: number;
  active: boolean;
}

/**
 * Administration des entités destinataires des demandes d'échange : liste, création, modification (code immuable),
 * activation et désactivation. L'entité CTC ne peut pas être désactivée (le serveur répond 409). Les erreurs ProblemDetail
 * du serveur sont affichées telles quelles.
 */
@Component({
  selector: 'app-exchange-destinations-admin',
  standalone: true,
  template: `
    <div class="tw-space-y-4">
      <div class="tw-flex tw-items-start tw-justify-between tw-gap-3">
        <div>
          <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900 dark:tw-text-gray-100">Entités d'échange</h2>
          <p class="tw-text-sm tw-text-gray-500 tw-mt-1">Entités que les demandeurs externes peuvent contacter, et rôles qui traitent leur file.</p>
        </div>
        <button type="button" (click)="startCreate()" class="tw-px-3 tw-py-2 tw-rounded tw-bg-blue-600 tw-text-white tw-text-sm">Nouvelle entité</button>
      </div>

      @if (error()) { <div class="tw-p-3 tw-rounded tw-bg-red-50 tw-text-red-700 tw-text-sm" role="alert">{{ error() }}</div> }

      @if (draft(); as d) {
        <form class="tw-bg-white dark:tw-bg-gray-800 tw-border tw-rounded-xl tw-p-4 tw-space-y-3" data-testid="form" (submit)="$event.preventDefault(); save()">
          <h3 class="tw-font-semibold">{{ d.id ? 'Modifier l\\'entité' : 'Nouvelle entité' }}</h3>
          <div class="tw-grid sm:tw-grid-cols-2 tw-gap-3">
            <div>
              <label for="xd-code" class="tw-block tw-text-sm">Code *</label>
              <input id="xd-code" type="text" [value]="d.code" [disabled]="!!d.id" (input)="patch({ code: $any($event.target).value.toUpperCase() })"
                     class="tw-w-full tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm tw-font-mono dark:tw-bg-gray-900 dark:tw-text-gray-100" />
              @if (!d.id && d.code && !codeValid()) {
                <p class="tw-text-xs tw-text-red-600">Lettres majuscules, chiffres et _ (2 à 50 caractères, première lettre obligatoire).</p>
              }
              @if (d.id) { <p class="tw-text-xs tw-text-gray-500">Le code ne peut plus être modifié.</p> }
            </div>
            <div>
              <label for="xd-label" class="tw-block tw-text-sm">Libellé *</label>
              <input id="xd-label" type="text" [value]="d.label" (input)="patch({ label: $any($event.target).value })"
                     class="tw-w-full tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm dark:tw-bg-gray-900 dark:tw-text-gray-100" />
            </div>
            <div class="sm:tw-col-span-2">
              <label for="xd-desc" class="tw-block tw-text-sm">Description</label>
              <input id="xd-desc" type="text" [value]="d.description" (input)="patch({ description: $any($event.target).value })"
                     class="tw-w-full tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm dark:tw-bg-gray-900 dark:tw-text-gray-100" />
            </div>
            <div>
              <label for="xd-order" class="tw-block tw-text-sm">Ordre d'affichage</label>
              <input id="xd-order" type="number" [value]="d.sortOrder" (input)="patch({ sortOrder: +$any($event.target).value })"
                     class="tw-w-32 tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm dark:tw-bg-gray-900 dark:tw-text-gray-100" />
            </div>
            <div class="tw-flex tw-items-end">
              <label class="tw-flex tw-items-center tw-gap-2 tw-text-sm">
                <input type="checkbox" [checked]="d.active" [disabled]="isCtc(d.code)" (change)="patch({ active: $any($event.target).checked })" /> Active
              </label>
            </div>
          </div>
          <fieldset>
            <legend class="tw-text-sm tw-font-medium">Rôles destinataires * (voient la file de l'entité et la traitent)</legend>
            <div class="tw-grid sm:tw-grid-cols-3 tw-gap-1 tw-mt-1">
              @for (r of roles; track r) {
                <label class="tw-flex tw-items-center tw-gap-2 tw-text-sm">
                  <input type="checkbox" [checked]="d.recipientRoles.includes(r)" (change)="toggleRole(r)" /> {{ roleLabel(r) }}
                </label>
              }
            </div>
          </fieldset>
          <div class="tw-flex tw-gap-2">
            <button type="submit" [disabled]="!valid() || busy()" class="tw-px-3 tw-py-1.5 tw-rounded tw-bg-blue-600 tw-text-white tw-text-sm disabled:tw-opacity-50">Enregistrer</button>
            <button type="button" (click)="cancel()" class="tw-px-3 tw-py-1.5 tw-rounded tw-border tw-text-sm">Annuler</button>
          </div>
        </form>
      }

      @if (loading()) {
        <p class="tw-text-sm tw-text-gray-500" role="status">Chargement…</p>
      } @else {
        <div class="tw-overflow-x-auto tw-bg-white dark:tw-bg-gray-800 tw-rounded-xl tw-border tw-border-gray-100 dark:tw-border-gray-700">
          <table class="tw-w-full tw-text-sm">
            <caption class="tw-sr-only">Entités d'échange</caption>
            <thead>
              <tr class="tw-text-left tw-text-xs tw-uppercase tw-text-gray-500">
                <th scope="col" class="tw-p-3">Code</th><th scope="col" class="tw-p-3">Libellé</th>
                <th scope="col" class="tw-p-3">Rôles destinataires</th><th scope="col" class="tw-p-3">Actif</th>
                <th scope="col" class="tw-p-3">Ordre</th><th scope="col" class="tw-p-3"><span class="tw-sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody data-testid="rows">
              @for (e of items(); track e.id) {
                <tr class="tw-border-t tw-border-gray-100 dark:tw-border-gray-700">
                  <td class="tw-p-3 tw-font-mono">{{ e.code }}</td>
                  <td class="tw-p-3">{{ e.label }}</td>
                  <td class="tw-p-3">{{ rolesText(e) }}</td>
                  <td class="tw-p-3">{{ e.active ? 'Oui' : 'Non' }}</td>
                  <td class="tw-p-3">{{ e.sortOrder }}</td>
                  <td class="tw-p-3 tw-whitespace-nowrap">
                    <button type="button" (click)="startEdit(e)" class="tw-underline tw-mr-3">Modifier</button>
                    <button type="button" (click)="toggleActive(e)" [disabled]="isCtc(e.code) && e.active || busy()"
                            [attr.title]="isCtc(e.code) ? 'L\\'entité CTC est obligatoire : elle ne peut pas être désactivée.' : null"
                            class="tw-underline disabled:tw-opacity-50 disabled:tw-no-underline">{{ e.active ? 'Désactiver' : 'Activer' }}</button>
                    @if (isCtc(e.code)) { <span class="tw-block tw-text-xs tw-text-gray-500">CTC ne peut pas être désactivée.</span> }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
})
export class ExchangeDestinationsAdminComponent implements OnInit {
  private readonly api = inject(ExchangeDestinationsAdminService);

  protected readonly roles = DESTINATION_RECIPIENT_ROLES;
  readonly items = signal<ExchangeDestinationAdmin[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly draft = signal<DestinationDraft | null>(null);

  /** Vrai si le code du brouillon respecte le format. */
  readonly codeValid = computed(() => DESTINATION_CODE_PATTERN.test(this.draft()?.code ?? ''));
  /** Vrai si le brouillon peut être enregistré. */
  readonly valid = computed(() => {
    const d = this.draft();
    return !!d && !!d.label.trim() && d.recipientRoles.length > 0 && (!!d.id || this.codeValid());
  });

  ngOnInit(): void { this.load(); }

  /** Charge les entités. */
  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.list().subscribe({
      next: l => { this.items.set(l); this.loading.set(false); },
      error: e => { this.loading.set(false); this.error.set(this.reason(e, 'Impossible de charger les entités.')); },
    });
  }

  /** @param code code d'entité @returns vrai pour l'entité CTC, non désactivable */
  isCtc(code: string): boolean { return code === DESTINATION_CTC; }

  /** @param role code `ROLE_…` @returns son libellé français */
  roleLabel(role: string): string { return SYSTEM_ROLE_LABEL[role as SystemRole] ?? role; }

  /** @param e entité @returns ses rôles destinataires en libellés français */
  rolesText(e: ExchangeDestinationAdmin): string { return e.recipientRoles.map(r => this.roleLabel(r)).join(', ') || '—'; }

  /** Ouvre le formulaire de création. */
  startCreate(): void {
    this.error.set(null);
    this.draft.set({ id: null, code: '', label: '', description: '', recipientRoles: [], sortOrder: (this.items().length + 1) * 10, active: true });
  }

  /** @param e entité à modifier */
  startEdit(e: ExchangeDestinationAdmin): void {
    this.error.set(null);
    this.draft.set({ id: e.id, code: e.code, label: e.label, description: e.description ?? '', recipientRoles: [...e.recipientRoles], sortOrder: e.sortOrder, active: e.active });
  }

  /** Ferme le formulaire. */
  cancel(): void { this.draft.set(null); }

  /** @param change champs à modifier dans le brouillon */
  patch(change: Partial<DestinationDraft>): void { this.draft.update(d => (d ? { ...d, ...change } : d)); }

  /** @param role rôle à cocher ou décocher */
  toggleRole(role: string): void {
    this.draft.update(d => d && ({ ...d, recipientRoles: d.recipientRoles.includes(role) ? d.recipientRoles.filter(r => r !== role) : [...d.recipientRoles, role] }));
  }

  /** Enregistre le brouillon (création ou modification). */
  save(): void {
    const d = this.draft();
    if (!d || !this.valid() || this.busy()) { return; }
    this.busy.set(true);
    this.error.set(null);
    const common = { label: d.label.trim(), description: d.description.trim() || undefined, recipientRoles: d.recipientRoles, sortOrder: d.sortOrder, active: d.active };
    const call$ = d.id ? this.api.update(d.id, common) : this.api.create({ code: d.code, ...common });
    call$.subscribe({
      next: saved => {
        this.busy.set(false);
        this.draft.set(null);
        this.items.update(l => (d.id ? l.map(x => (x.id === saved.id ? saved : x)) : [...l, saved]).sort((a, b) => a.sortOrder - b.sortOrder));
      },
      error: e => { this.busy.set(false); this.error.set(this.reason(e, 'Enregistrement impossible.')); },
    });
  }

  /** @param e entité dont on inverse l'état actif */
  toggleActive(e: ExchangeDestinationAdmin): void {
    if (this.busy() || (this.isCtc(e.code) && e.active)) { return; }
    this.busy.set(true);
    this.error.set(null);
    this.api.update(e.id, { label: e.label, description: e.description ?? undefined, recipientRoles: e.recipientRoles, sortOrder: e.sortOrder, active: !e.active }).subscribe({
      next: saved => { this.busy.set(false); this.items.update(l => l.map(x => (x.id === saved.id ? saved : x))); },
      error: err => { this.busy.set(false); this.error.set(this.reason(err, 'Changement d\'état impossible.')); },
    });
  }

  private reason(e: HttpErrorResponse, fallback: string): string {
    return e?.error?.detail ?? (e?.status === 403 ? 'Droits insuffisants.' : fallback);
  }
}
