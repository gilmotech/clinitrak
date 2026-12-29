import { Component, computed, inject, signal } from '@angular/core';
import { TenantLinksService } from '../../core/services/tenant-links.service';
import { LayoutStateService } from '../layout-state.service';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { currentUser, hasAnyRole, hasModule } from '../../core/store/auth.store';
import { ModuleCode, SystemRole } from '../../core/models/user.model';
import { EXCHANGE_STAFF_ROLES } from '../../features/exchange-requests/exchange-requests.permissions';

/** Definition d'un item de navigation dans la sidebar. */
interface NavItem {
  label: string;
  /** Classe PrimeIcons (sans le prefixe 'pi'). */
  icon: string;
  route: string;
  /** Roles autorises — tableau vide = accessible a tous les utilisateurs connectes. */
  roles?: SystemRole[];
  /** Module vendable requis — absent = pas de condition de licence. */
  module?: ModuleCode;
  badge?: string;
}

/**
 * Sidebar de navigation principale de CliniTrak.
 *
 * <p>Affiche uniquement les modules accessibles a l'utilisateur courant
 * (filtrage base sur les roles et sur les modules vendables du tenant, claim JWT `modules`).
 *
 * <p>Supporte un mode reduit (icones uniquement) bascule par l'utilisateur.
 */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <!-- Fond du tiroir (petit écran seulement) -->
    @if (layout.mobileMenuOpen()) {
      <div class="md:tw-hidden tw-fixed tw-inset-0 tw-z-40 tw-bg-black/40" (click)="layout.closeMobileMenu()" aria-hidden="true"></div>
    }

    <aside
      class="tw-flex tw-flex-col tw-h-screen tw-bg-shell-sidebar tw-text-shell-sidebar-text
             tw-border-r tw-border-shell-border tw-transition-all tw-duration-300 tw-w-64 md:tw-translate-x-0
             tw-fixed tw-inset-y-0 tw-left-0 tw-z-50 md:tw-sticky md:tw-top-0 md:tw-z-auto"
      [class.md:tw-w-16]="collapsed()"
      [class.-tw-translate-x-full]="!layout.mobileMenuOpen()"
      aria-label="Navigation principale"
    >
      <!-- Logo -->
      <div class="tw-flex tw-items-center tw-justify-between tw-px-4 tw-h-16 tw-border-b tw-border-shell-border tw-flex-shrink-0">
        @if (!collapsed() || layout.mobileMenuOpen()) {
          <div class="tw-flex tw-items-center tw-gap-2">
            <i class="pi pi-heart-fill tw-text-shell-active-text tw-text-2xl"></i>
            <span class="tw-font-bold tw-text-lg tw-tracking-wide tw-text-shell-active-text">CliniTrak</span>
          </div>
        }
        <button
          (click)="toggleCollapse()"
          class="tw-hidden md:tw-block tw-p-1.5 tw-rounded tw-text-shell-sidebar-text hover:tw-bg-shell-sidebar-hover hover:tw-text-shell-active-text
                 tw-transition-colors tw-flex-shrink-0 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-shell-focus"
          [title]="collapsed() ? 'Agrandir la sidebar' : 'Reduire la sidebar'"
          [attr.aria-label]="collapsed() ? 'Agrandir le menu' : 'Réduire le menu'"
        >
          <i [class]="'pi ' + (collapsed() ? 'pi-chevron-right' : 'pi-chevron-left')"></i>
        </button>
        <button
          (click)="layout.closeMobileMenu()"
          class="md:tw-hidden tw-p-1.5 tw-rounded tw-text-shell-sidebar-text hover:tw-bg-shell-sidebar-hover focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-shell-focus"
          aria-label="Fermer le menu"
        >
          <i class="pi pi-times"></i>
        </button>
      </div>

      <!-- Navigation principale : défile seule quand elle dépasse -->
      <nav class="tw-flex-1 tw-min-h-0 tw-py-4 tw-overflow-y-auto">
        <ul class="tw-space-y-0.5 tw-px-2">
          @for (item of visibleNavItems(); track item.route) {
            <li>
              <a
                [routerLink]="item.route"
                routerLinkActive="tw-bg-shell-sidebar-active !tw-text-shell-active-text tw-font-semibold !tw-border-shell-accent"
                [routerLinkActiveOptions]="{ exact: item.route === '/dashboard' }"
                class="tw-flex tw-items-center tw-gap-3 tw-px-3 tw-py-2.5 tw-rounded-lg tw-border-l-4 tw-border-transparent
                       tw-text-shell-sidebar-text hover:tw-bg-shell-sidebar-hover hover:tw-text-shell-active-text
                       tw-transition-colors tw-no-underline focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-shell-focus"
                [title]="collapsed() ? item.label : ''"
                (click)="layout.closeMobileMenu()"
              >
                <i [class]="item.icon + ' tw-text-lg tw-flex-shrink-0'"></i>

                @if (!collapsed() || layout.mobileMenuOpen()) {
                  <span class="tw-text-sm tw-font-medium tw-flex-1 tw-truncate">{{ item.label }}</span>
                  @if (item.badge) {
                    <span class="tw-bg-shell-sidebar-active tw-text-shell-active-text tw-text-xs tw-px-1.5 tw-py-0.5 tw-rounded-full tw-flex-shrink-0">
                      {{ item.badge }}
                    </span>
                  }
                }
              </a>
            </li>
          }
          @if (links.dataCollectUrl(); as dataCollect) {
            <li>
              <a [href]="dataCollect" target="_blank" rel="noopener noreferrer" data-testid="datacollect"
                 class="tw-flex tw-items-center tw-gap-3 tw-px-3 tw-py-2.5 tw-rounded-lg tw-border-l-4 tw-border-transparent
                        tw-text-shell-sidebar-text hover:tw-bg-shell-sidebar-hover hover:tw-text-shell-active-text
                        tw-transition-colors tw-no-underline focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-shell-focus"
                 [title]="collapsed() ? 'DataCollect' : ''" (click)="layout.closeMobileMenu()">
                <i class="pi pi-external-link tw-text-lg tw-flex-shrink-0" aria-hidden="true"></i>
                @if (!collapsed() || layout.mobileMenuOpen()) {
                  <span class="tw-text-sm tw-font-medium tw-flex-1 tw-truncate">DataCollect</span>
                  <span class="tw-sr-only">(s'ouvre dans un nouvel onglet)</span>
                }
              </a>
            </li>
          }
        </ul>
      </nav>

      <!-- Utilisateur connecte (pied de menu, toujours collé en bas) -->
      <div class="tw-border-t tw-border-shell-border tw-flex-shrink-0">
        @if (!collapsed() || layout.mobileMenuOpen()) {
          <div class="tw-px-4 tw-py-3">
            <div class="tw-flex tw-items-center tw-gap-2">
              <div class="tw-w-8 tw-h-8 tw-rounded-full tw-bg-shell-sidebar-active tw-text-shell-active-text tw-flex tw-items-center tw-justify-center tw-text-sm tw-font-bold tw-flex-shrink-0">
                {{ userInitials() }}
              </div>
              <div class="tw-flex-1 tw-min-w-0">
                <p class="tw-text-sm tw-font-medium tw-text-shell-active-text tw-truncate">{{ currentUser()?.displayName }}</p>
                <p class="tw-text-xs tw-text-shell-sidebar-text tw-truncate">{{ currentUser()?.email }}</p>
              </div>
            </div>
          </div>
        } @else {
          <div class="tw-px-2 tw-py-3 tw-flex tw-justify-center">
            <div class="tw-w-8 tw-h-8 tw-rounded-full tw-bg-shell-sidebar-active tw-text-shell-active-text tw-flex tw-items-center tw-justify-center tw-text-sm tw-font-bold">
              {{ userInitials() }}
            </div>
          </div>
        }
      </div>
    </aside>
  `,
  host: { class: 'tw-block tw-h-full', '(document:keydown.escape)': 'layout.closeMobileMenu()' },
})
export class SidebarComponent {

  protected readonly layout = inject(LayoutStateService);
  protected readonly links = inject(TenantLinksService);

  constructor() {
    // Chargé une fois à l'affichage du menu (donc après la connexion) puis mis en cache dans un signal.
    this.links.load();
  }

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
      module: ModuleCode.CTC,
    },
    {
      label: 'Ethique (CE)',
      icon: 'pi pi-shield',
      route: '/ethics',
      module: ModuleCode.ETHICS,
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
      module: ModuleCode.CTC,
      roles: [
        SystemRole.CTC_DESK,
        SystemRole.CTC_CRA,
        SystemRole.CTC_PM,
        SystemRole.CTC_COFI,
        SystemRole.CTC_MANAGER,
        SystemRole.CTC_COORDINATOR,
        SystemRole.ADMIN_TENANT,
        SystemRole.SUPER_ADMIN,
      ],
    },
    {
      label: 'Pharmacie',
      icon: 'pi pi-database',
      route: '/pharmacy',
      module: ModuleCode.PHARMACY,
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
      module: ModuleCode.BILLING,
      roles: [
        SystemRole.CTC_COFI,
        SystemRole.CTC_PM,
        SystemRole.CTC_MANAGER,
        SystemRole.CTC_COORDINATOR,
        SystemRole.ADMIN_TENANT,
        SystemRole.SUPER_ADMIN,
        // pharmacie et comité d'éthique : leurs propres brouillons seulement (contrôlé par le serveur)
        SystemRole.PHARMACIST,
        SystemRole.CE_SECRETARY,
        SystemRole.CE_COORDINATOR,
      ],
    },
    {
      label: 'Echanges externes',
      icon: 'pi pi-globe',
      route: '/exchange',
      module: ModuleCode.EXCHANGE,
      roles: [
        SystemRole.EXTERNAL,
        SystemRole.INVESTIGATOR,
        SystemRole.ADMIN_TENANT,
        SystemRole.SUPER_ADMIN,
      ],
    },
    {
      label: 'Demandes d\'échange',
      icon: 'pi pi-inbox',
      route: '/exchange-requests',
      module: ModuleCode.EXCHANGE,
      roles: EXCHANGE_STAFF_ROLES,
    },
    {
      label: 'Documents',
      icon: 'pi pi-folder',
      route: '/documents',
      module: ModuleCode.DOCUMENT,
    },
    {
      label: 'Personnalisation',
      icon: 'pi pi-tags',
      route: '/admin/personalization',
      roles: [
        SystemRole.ADMIN_TENANT,
        SystemRole.SUPER_ADMIN,
      ],
    },
    {
      label: 'Entités d\'échange',
      icon: 'pi pi-share-alt',
      route: '/admin/exchange-destinations',
      module: ModuleCode.EXCHANGE,
      roles: [
        SystemRole.ADMIN_TENANT,
        SystemRole.SUPER_ADMIN,
      ],
    },
    {
      label: 'Liens externes',
      icon: 'pi pi-link',
      route: '/admin/links',
      roles: [
        SystemRole.ADMIN_TENANT,
        SystemRole.SUPER_ADMIN,
      ],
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
      if (item.module && !hasModule(item.module)) return false;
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
