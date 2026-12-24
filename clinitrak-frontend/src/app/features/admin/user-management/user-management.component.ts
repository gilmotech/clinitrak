import { Component, inject, signal, ChangeDetectionStrategy, WritableSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GdsBadge, GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsToastService } from '@gilmotech/design-system';
import { GtPageHeader } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { SystemRole } from '../../../core/models/user.model';

/** Représentation simplifiée d'un utilisateur pour l'administration. */
interface AdminUser {
  id: string;
  email: string;
  role: string;
  status: string;
}

/** Rôle disponible pour l'attribution. */
interface RoleOption {
  name: string;
  value: string;
}

/** Rôles disponibles pour l'attribution. */
const ALL_ROLES: RoleOption[] = Object.entries(SystemRole).map(([, value]) => ({
  name: value.replace('ROLE_', ''),
  value,
}));

/** Données mockées d'utilisateurs. */
const MOCK_USERS: AdminUser[] = [
  { id: '1', email: 'admin@clinique.be',       role: SystemRole.ADMIN_TENANT, status: 'ACTIVE' },
  { id: '2', email: 'secretaire@clinique.be',  role: SystemRole.CE_SECRETARY, status: 'ACTIVE' },
  { id: '3', email: 'pharmacien@clinique.be',  role: SystemRole.PHARMACIST,   status: 'ACTIVE' },
  { id: '4', email: 'investigateur@pharma.be', role: SystemRole.INVESTIGATOR, status: 'INACTIVE' },
  { id: '5', email: 'ctc.pm@clinique.be',      role: SystemRole.CTC_PM,       status: 'ACTIVE' },
];

/**
 * Composant de gestion des utilisateurs d'un tenant.
 *
 * <p>Affiche la liste des utilisateurs et permet de gérer leurs rôles
 * via deux listes (rôles disponibles / rôles attribués) et des boutons de transfert.
 */
@Component({
  selector: 'app-user-management',
  standalone: true,
  imports: [FormsModule, GdsBadge, GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsTable, GdsTableCell, GtPageHeader],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Gestion des utilisateurs" [subtitle]="users().length + ' utilisateur(s)'" />

      <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">

        <!-- Tableau utilisateurs -->
        <gds-card variant="outlined" padding="p-0">
          <h2 class="m-0 px-5 pb-3 pt-5 text-lg font-semibold text-ink">Utilisateurs</h2>
          <gds-table
            [value]="users()"
            [columns]="columns"
            dataKey="id"
            size="sm"
            rowClickable
            [rowClass]="rowClass"
            ariaLabel="Liste des utilisateurs"
            emptyMessage="Aucun utilisateur."
            (rowClick)="onUserSelect({ data: $event })"
          >
            <ng-template gdsCell="email" let-row="row">
              <span class="text-ink">{{ row.email }}</span>
            </ng-template>
            <ng-template gdsCell="role" let-row="row">
              <gds-badge variant="info" size="sm">{{ formatRole(row.role) }}</gds-badge>
            </ng-template>
            <ng-template gdsCell="status" let-row="row">
              <gds-badge [variant]="row.status === 'ACTIVE' ? 'success' : 'neutral'" size="sm" dot>{{ row.status }}</gds-badge>
            </ng-template>
          </gds-table>
        </gds-card>

        <!-- Rôles -->
        <gds-card variant="outlined">
          <h2 class="m-0 mb-4 text-lg font-semibold text-ink">
            {{ selectedUser() ? 'Rôles — ' + getSelectedUserEmail() : 'Rôles (sélectionnez un utilisateur)' }}
          </h2>
          @if (!selectedUser()) {
            <div class="flex flex-col items-center gap-2 py-8 text-ink-faint">
              <gds-icon name="chevron-left" [size]="32" />
              <p class="m-0 text-sm">Sélectionnez un utilisateur pour gérer ses rôles</p>
            </div>
          } @else {
            <div class="grid grid-cols-1 items-start gap-3 md:grid-cols-[1fr_auto_1fr]">
              <div class="rounded-control border border-border">
                <p class="m-0 border-b border-border bg-muted px-3 py-2 text-sm font-medium text-ink">Rôles disponibles</p>
                <ul class="m-0 max-h-72 list-none overflow-auto p-2">
                  @for (role of availableRoles(); track role.value) {
                    <li class="px-1 py-1">
                      <gds-checkbox
                        [label]="role.name"
                        [ngModel]="selectedAvailable().includes(role.value)"
                        (ngModelChange)="toggle(selectedAvailable, role.value, $event)"
                      />
                    </li>
                  } @empty {
                    <li class="px-1 py-2 text-sm text-ink-faint">Aucun rôle disponible</li>
                  }
                </ul>
              </div>

              <div class="flex justify-center gap-2 md:mt-24 md:flex-col">
                <gds-button variant="secondary" iconOnly ariaLabel="Attribuer les rôles sélectionnés"
                            [disabled]="selectedAvailable().length === 0" (click)="assignSelected()">
                  <gds-icon name="chevron-right" [size]="18" />
                </gds-button>
                <gds-button variant="secondary" iconOnly ariaLabel="Retirer les rôles sélectionnés"
                            [disabled]="selectedAssigned().length === 0" (click)="removeSelected()">
                  <gds-icon name="chevron-left" [size]="18" />
                </gds-button>
              </div>

              <div class="rounded-control border border-border">
                <p class="m-0 border-b border-border bg-muted px-3 py-2 text-sm font-medium text-ink">Rôles attribués</p>
                <ul class="m-0 max-h-72 list-none overflow-auto p-2">
                  @for (role of assignedRoles(); track role.value) {
                    <li class="px-1 py-1">
                      <gds-checkbox
                        [label]="role.name"
                        [ngModel]="selectedAssigned().includes(role.value)"
                        (ngModelChange)="toggle(selectedAssigned, role.value, $event)"
                      />
                    </li>
                  } @empty {
                    <li class="px-1 py-2 text-sm text-ink-faint">Aucun rôle attribué</li>
                  }
                </ul>
              </div>
            </div>

            <div class="mt-4 flex justify-end">
              <gds-button (click)="saveRoles()">
                <gds-icon gdsIconLeading name="check" [size]="18" />
                Enregistrer les rôles
              </gds-button>
            </div>
          }
        </gds-card>

      </div>
    </div>
  `,
})
export class UserManagementComponent {

  private readonly toasts = inject(GdsToastService);

  /** Liste des utilisateurs (données mockées). */
  protected readonly users = signal<AdminUser[]>(MOCK_USERS);

  /** Identifiant de l'utilisateur sélectionné. */
  protected readonly selectedUser = signal<string | null>(null);

  /** Rôles disponibles (non encore attribués). */
  protected readonly availableRoles = signal<RoleOption[]>([...ALL_ROLES]);

  /** Rôles attribués à l'utilisateur sélectionné. */
  protected readonly assignedRoles = signal<RoleOption[]>([]);

  /** Rôles cochés dans la liste des rôles disponibles. */
  protected readonly selectedAvailable = signal<string[]>([]);

  /** Rôles cochés dans la liste des rôles attribués. */
  protected readonly selectedAssigned = signal<string[]>([]);

  /** Colonnes du tableau des utilisateurs. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'email', header: 'Email' },
    { field: 'role', header: 'Rôle' },
    { field: 'status', header: 'Statut' },
  ];

  /** Met en évidence la ligne de l'utilisateur sélectionné. */
  protected readonly rowClass = (row: AdminUser): string => (this.selectedUser() === row.id ? 'bg-brand-50' : '');

  /**
   * Sélectionne un utilisateur et initialise les listes de rôles.
   *
   * @param event Événement de sélection de ligne
   */
  protected onUserSelect(event: { data?: AdminUser }): void {
    if (!event.data) return;
    const user = event.data;
    this.selectedUser.set(user.id);

    const assigned = ALL_ROLES.filter(r => r.value === user.role);
    const available = ALL_ROLES.filter(r => r.value !== user.role);

    this.assignedRoles.set([...assigned]);
    this.availableRoles.set([...available]);
    this.selectedAvailable.set([]);
    this.selectedAssigned.set([]);
  }

  /** Coche ou décoche une valeur dans une liste de sélection. */
  protected toggle(list: WritableSignal<string[]>, value: string, checked: boolean): void {
    list.update(l => (checked ? [...l, value] : l.filter(v => v !== value)));
  }

  /** Déplace les rôles cochés des disponibles vers les attribués. */
  protected assignSelected(): void {
    const items = this.availableRoles().filter(r => this.selectedAvailable().includes(r.value));
    this.onRoleAssigned({ items });
    this.selectedAvailable.set([]);
  }

  /** Déplace les rôles cochés des attribués vers les disponibles. */
  protected removeSelected(): void {
    const items = this.assignedRoles().filter(r => this.selectedAssigned().includes(r.value));
    this.onRoleRemoved({ items });
    this.selectedAssigned.set([]);
  }

  /**
   * Callback lors du déplacement d'un rôle vers la cible.
   *
   * @param event Rôles déplacés
   */
  protected onRoleAssigned(event: { items: RoleOption[] }): void {
    const current = this.assignedRoles();
    this.assignedRoles.set([...current, ...event.items]);
    this.availableRoles.update(r => r.filter(x => !event.items.find(i => i.value === x.value)));
  }

  /**
   * Callback lors du retrait d'un rôle.
   *
   * @param event Rôles retirés
   */
  protected onRoleRemoved(event: { items: RoleOption[] }): void {
    const current = this.availableRoles();
    this.availableRoles.set([...current, ...event.items]);
    this.assignedRoles.update(r => r.filter(x => !event.items.find(i => i.value === x.value)));
  }

  /**
   * Sauvegarde les rôles attribués (simulation).
   */
  protected saveRoles(): void {
    // Ici, on enverrait l'appel API avec les rôles assignés
    console.info('Rôles à enregistrer pour', this.selectedUser(), ':', this.assignedRoles().map(r => r.value));
    this.toasts.info('Rôles enregistrés (simulation, aucun appel API).');
  }

  /**
   * Retourne l'email de l'utilisateur sélectionné.
   */
  protected getSelectedUserEmail(): string {
    return this.users().find(u => u.id === this.selectedUser())?.email ?? '';
  }

  /**
   * Formate un rôle pour l'affichage (supprime le préfixe ROLE_).
   *
   * @param role Valeur du rôle
   */
  protected formatRole(role: string): string {
    return role.replace('ROLE_', '');
  }
}
