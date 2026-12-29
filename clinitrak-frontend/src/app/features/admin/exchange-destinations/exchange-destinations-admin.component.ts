import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GdsBadge, GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsInputNumber, GdsModal } from '@gilmotech/design-system';
import { GtAlert, GtPageHeader } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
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
  imports: [
    FormsModule, GdsBadge, GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsInputNumber, GdsModal,
    GdsTable, GdsTableCell, GtAlert, GtPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">
      <gt-page-header heading="Entités d'échange" subtitle="Entités que les demandeurs externes peuvent contacter, et rôles qui traitent leur file.">
        <gds-button (click)="startCreate()">
          <gds-icon gdsIconLeading name="plus" [size]="18" />
          Nouvelle entité
        </gds-button>
      </gt-page-header>

      @if (error()) { <gt-alert variant="danger">{{ error() }}</gt-alert> }

      <gds-card variant="outlined" padding="p-0 overflow-x-auto">
        <gds-table
          [value]="items()" [columns]="columns" [loading]="loading()" dataKey="id" size="sm"
          ariaLabel="Entités d'échange" emptyMessage="Aucune entité."
        >
          <ng-template gdsCell="code" let-e="row"><span class="font-mono">{{ e.code }}</span></ng-template>
          <ng-template gdsCell="roles" let-e="row">{{ rolesText(e) }}</ng-template>
          <ng-template gdsCell="active" let-e="row">
            <gds-badge [variant]="e.active ? 'success' : 'neutral'" dot>{{ e.active ? 'Oui' : 'Non' }}</gds-badge>
          </ng-template>
          <ng-template gdsCell="actions" let-e="row">
            <div class="flex flex-wrap items-center justify-end gap-2">
              <gds-button variant="secondary" size="sm" (click)="startEdit(e)">Modifier</gds-button>
              <gds-button
                variant="secondary" size="sm" [disabled]="(isCtc(e.code) && e.active) || busy()"
                [attr.title]="isCtc(e.code) ? 'L’entité CTC est obligatoire : elle ne peut pas être désactivée.' : null"
                (click)="toggleActive(e)"
              >{{ e.active ? 'Désactiver' : 'Activer' }}</gds-button>
              @if (isCtc(e.code)) { <span class="text-xs text-ink-faint">CTC ne peut pas être désactivée.</span> }
            </div>
          </ng-template>
        </gds-table>
      </gds-card>
    </div>

    <gds-modal
      [open]="!!draft()" size="lg" closeLabel="Fermer" (dismiss)="cancel()"
      [heading]="draft()?.id ? 'Modifier l’entité' : 'Nouvelle entité'"
    >
      @if (draft(); as d) {
        <form class="flex flex-col gap-4" data-testid="form" (submit)="$event.preventDefault(); save()">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <gds-input
              label="Code" required [disabled]="!!d.id" [ngModel]="d.code" (ngModelChange)="patch({ code: ($event ?? '').toUpperCase() })"
              [ngModelOptions]="{ standalone: true }" [error]="!d.id && d.code && !codeValid() ? 'Lettres majuscules, chiffres et _ (2 à 50 caractères, première lettre obligatoire).' : ''"
              [hint]="d.id ? 'Le code ne peut plus être modifié.' : ''"
            />
            <gds-input label="Libellé" required [ngModel]="d.label" (ngModelChange)="patch({ label: $event ?? '' })" [ngModelOptions]="{ standalone: true }" />
            <gds-input class="sm:col-span-2" label="Description" [ngModel]="d.description" (ngModelChange)="patch({ description: $event ?? '' })" [ngModelOptions]="{ standalone: true }" />
            <gds-input-number label="Ordre d'affichage" [ngModel]="d.sortOrder" (ngModelChange)="patch({ sortOrder: $event ?? 0 })" [ngModelOptions]="{ standalone: true }" />
            <div class="flex items-end pb-2">
              <gds-checkbox label="Active" [disabled]="isCtc(d.code)" [ngModel]="d.active" (ngModelChange)="patch({ active: !!$event })" [ngModelOptions]="{ standalone: true }" />
            </div>
          </div>
          <fieldset class="m-0 border-0 p-0">
            <legend class="mb-2 p-0 text-sm font-medium text-ink">Rôles destinataires * (voient la file de l'entité et la traitent)</legend>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
              @for (r of roles; track r) {
                <gds-checkbox [label]="roleLabel(r)" [ngModel]="d.recipientRoles.includes(r)" (ngModelChange)="toggleRole(r)" [ngModelOptions]="{ standalone: true }" />
              }
            </div>
          </fieldset>
        </form>
      }
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="cancel()">Annuler</gds-button>
        <gds-button [disabled]="!valid() || busy()" [loading]="busy()" (click)="save()">
          <gds-icon gdsIconLeading name="check" [size]="18" />
          Enregistrer
        </gds-button>
      </div>
    </gds-modal>
  `,
})
export class ExchangeDestinationsAdminComponent implements OnInit {
  private readonly api = inject(ExchangeDestinationsAdminService);

  protected readonly roles = DESTINATION_RECIPIENT_ROLES;
  protected readonly columns: GdsTableColumn[] = [
    { field: 'code', header: 'Code' },
    { field: 'label', header: 'Libellé' },
    { field: 'roles', header: 'Rôles destinataires' },
    { field: 'active', header: 'Actif' },
    { field: 'sortOrder', header: 'Ordre' },
    { field: 'actions', header: '', align: 'end' },
  ];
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
