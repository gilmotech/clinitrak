import { Component, computed, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgClass } from '@angular/common';
import { currentUser, hasAnyRole } from '../../core/store/auth.store';
import { SystemRole } from '../../core/models/user.model';

/** Definition d'un item de navigation dans la sidebar. */
interface NavItem {
  label: string;
  /** Classe PrimeIcons (sans le prefixe 'pi'). */
  icon: string;
  route: string;
  /** Roles autorises — tableau vide = accessible a tous les utilisateurs connectes. */
  roles?: SystemRole[];
  badge?: string;
}

/**
 * Sidebar de navigation principale de CliniTrak.
 *
 * <p>Affiche uniquement les modules accessibles a l'utilisateur courant
 * (filtrage base sur les roles via les signals Angular).
 *
 * <p>Supporte un mode reduit (icones uniquement) bascule par l'utilisateur.
 */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, NgClass],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <aside
      class="flex flex-col bg-slate-900 text-white shadow-xl transition-all duration-300"
      [class.w-64]="!collapsed()"
      [class.w-16]="collapsed()"
    >
      <!-- Logo -->
      <div class="flex items-center justify-between px-4 py-5 border-b border-slate-700 flex-shrink-0">
        @if (!collapsed()) {
          <div class="flex items-center gap-2">
            <i class="pi pi-heart-fill text-blue-400 text-2xl"></i>
            <span class="font-bold text-lg tracking-wide">CliniTrak</span>
          </div>
        }
        <button
          (click)="toggleCollapse()"
          class="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-700 transition-colors flex-shrink-0"
          [title]="collapsed() ? 'Agrandir la sidebar' : 'Reduire la sidebar'"
        >
          <i [class]="'pi ' + (collapsed() ? 'pi-chevron-right' : 'pi-chevron-left')"></i>
        </button>
      </div>

      <!-- Navigation principale -->
      <nav class="flex-1 py-4 overflow-y-auto">
        <ul class="space-y-0.5 px-2">
          @for (item of visibleNavItems(); track item.route) {
            <li>
              <a
                [routerLink]="item.route"
                routerLinkActive="bg-blue-600 !text-white"
                [routerLinkActiveOptions]="{ exact: item.route === '/dashboard' }"
                class="flex items-center gap-3 px-3 py-2.5 rounded-lg
                       text-slate-300 hover:bg-slate-700 hover:text-white
                       transition-colors group no-underline"
                [title]="collapsed() ? item.label : ''"
              >
                <!-- Icone du module -->
                <i [class]="item.icon + ' text-lg flex-shrink-0'"></i>

                @if (!collapsed()) {
                  <span class="text-sm font-medium flex-1 truncate">{{ item.label }}</span>
                  @if (item.badge) {
                    <span class="bg-blue-500 text-white text-xs px-1.5 py-0.5 rounded-full flex-shrink-0">
                      {{ item.badge }}
                    </span>
                  }
                }
              </a>
            </li>
          }
        </ul>
      </nav>

      <!-- Utilisateur connecte (pied de sidebar) -->
      <div class="border-t border-slate-700 flex-shrink-0">
        @if (!collapsed()) {
          <div class="px-4 py-3">
            <div class="flex items-center gap-2">
              <div class="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-sm font-bold flex-shrink-0">
                {{ userInitials() }}
              </div>
              <div class="flex-1 min-w-0">
                <p class="text-sm font-medium text-white truncate">{{ currentUser()?.displayName }}</p>
                <p class="text-xs text-slate-400 truncate">{{ currentUser()?.email }}</p>
              </div>
            </div>
          </div>
        } @else {
          <div class="px-2 py-3 flex justify-center">
            <div class="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-sm font-bold">
              {{ userInitials() }}
            </div>
          </div>
        }
      </div>
    </aside>
  `,
})
export class SidebarComponent {

  protected readonly currentUser = currentUser;
  protected readonly collapsed = signal(false);

  /** Tous les items de navigation avec leurs roles requis. */
  private readonly allNavItems: NavItem[] = [
    {
      label: 'Tableau de bord',
      icon: 'pi pi-home',
      route: '/dashboard',
    },
    {
      label: 'Etudes',
      icon: 'pi pi-file-edit',
      route: '/studies',
    },
    {
      label: 'Ethique (CE)',
      icon: 'pi pi-shield',
      route: '/ethics',
      roles: [
        SystemRole.CE_SECRETARY,
        SystemRole.CE_COORDINATOR,
        SystemRole.ADMIN_TENANT,
        SystemRole.SUPER_ADMIN,
      ],
    },
    {
      label: 'CTC',
      icon: 'pi pi-sitemap',
      route: '/ctc',
      roles: [
        SystemRole.CTC_DESK,
        SystemRole.CTC_CRA,
        SystemRole.CTC_PM,
        SystemRole.CTC_COFI,
        SystemRole.ADMIN_TENANT,
        SystemRole.SUPER_ADMIN,
      ],
    },
    {
      label: 'Pharmacie',
      icon: 'pi pi-database',
      route: '/pharmacy',
      roles: [
        SystemRole.PHARMACIST,
        SystemRole.ADMIN_TENANT,
        SystemRole.SUPER_ADMIN,
      ],
    },
    {
      label: 'Facturation',
      icon: 'pi pi-euro',
      route: '/billing',
      roles: [
        SystemRole.CTC_COFI,
        SystemRole.ADMIN_TENANT,
        SystemRole.SUPER_ADMIN,
      ],
    },
    {
      label: 'Echanges externes',
      icon: 'pi pi-globe',
      route: '/exchange',
      roles: [
        SystemRole.EXTERNAL,
        SystemRole.INVESTIGATOR,
        SystemRole.ADMIN_TENANT,
        SystemRole.SUPER_ADMIN,
      ],
    },
    {
      label: 'Documents',
      icon: 'pi pi-folder',
      route: '/documents',
    },
    {
      label: 'Notifications',
      icon: 'pi pi-bell',
      route: '/notifications',
    },
    {
      label: 'Administration',
      icon: 'pi pi-cog',
      route: '/admin',
      roles: [
        SystemRole.ADMIN_TENANT,
        SystemRole.SUPER_ADMIN,
      ],
    },
  ];

  /**
   * Items filtres selon les roles de l'utilisateur courant.
   *
   * <p>Un item sans roles definis est visible par tous les utilisateurs connectes.
   */
  protected readonly visibleNavItems = computed(() => {
    return this.allNavItems.filter(item => {
      if (!item.roles || item.roles.length === 0) return true;
      return hasAnyRole(...item.roles)();
    });
  });

  /** Initiales de l'utilisateur pour l'avatar. */
  protected readonly userInitials = computed(() => {
    const user = currentUser();
    if (!user) return '?';
    const first = user.firstName?.charAt(0) ?? '';
    const last = user.lastName?.charAt(0) ?? '';
    return `${first}${last}`.toUpperCase() || user.email.charAt(0).toUpperCase();
  });

  /** Bascule l'etat reduit/etendu de la sidebar. */
  protected toggleCollapse(): void {
    this.collapsed.update(v => !v);
  }
}
