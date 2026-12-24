import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import {
  GdsIcon, GdsMenuItem, GdsNavGroup, GdsNavItem, GdsSelect, GdsShell, GdsSidebar,
  GdsThemeToggle, GdsToastHost, GdsTopbar, GdsUserMenu, GdsIconName,
} from '@gilmotech/design-system';
import { GT_TEXTS } from '@gilmotech/design-system/app';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageService, ConfirmationService } from 'primeng/api';
import { OfflineBannerComponent } from '../../shared/components/offline-banner/offline-banner.component';
import { NotificationPanelComponent } from '../../shared/components/notification-panel/notification-panel.component';
import { currentUser, hasAnyRole } from '../../core/store/auth.store';
import { SystemRole } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';

/** Entrée de navigation de la sidebar. */
interface NavEntry {
  label: string;
  icon: GdsIconName;
  route: string;
  /** Rôles autorisés — absent ou vide = tous les utilisateurs connectés. */
  roles?: SystemRole[];
}

/**
 * Layout principal de CliniTrak, bâti sur le shell du design system Gilmotech.
 *
 * <p>Structure : barre supérieure (tenant switcher SUPER_ADMIN, notifications, thème clair/sombre,
 * menu du compte), sidebar filtrée par rôles, contenu routé et hôte de toasts.
 *
 * <p>{@link MessageService} et {@link ConfirmationService} PrimeNG restent fournis, avec leurs hôtes,
 * tant que des écrans non migrés les injectent (retrait au lot 6).
 */
@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    RouterOutlet, FormsModule,
    GdsShell, GdsTopbar, GdsSidebar, GdsNavGroup, GdsNavItem, GdsUserMenu, GdsMenuItem,
    GdsThemeToggle, GdsToastHost, GdsSelect, GdsIcon,
    OfflineBannerComponent, NotificationPanelComponent,
    ToastModule, ConfirmDialogModule,
  ],
  providers: [MessageService, ConfirmationService],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <app-offline-banner />

    <gds-shell>
      <gds-topbar gdsTopbar appName="CliniTrak" [menuLabel]="texts.openMenu">
        <gds-icon gdsLogo name="activity" [size]="28" class="text-white" aria-hidden="true" />

        <div gdsActions class="flex items-center gap-2">
          @if (isSuperAdmin()) {
            <gds-select
              class="hidden w-44 md:block"
              appearance="on-brand" size="sm"
              ariaLabel="Changer de tenant" placeholder="Changer de tenant"
              [options]="tenants" optionLabel="label" optionValue="value"
              [ngModel]="selectedTenant" (ngModelChange)="onTenantChange($event)"
            />
          }
          <app-notification-panel />
          <gds-theme-toggle appearance="on-brand" [darkLabel]="texts.darkMode" [lightLabel]="texts.lightMode" />
          @if (currentUser(); as u) {
            <gds-user-menu
              appearance="on-brand" [name]="u.displayName" [email]="firstRole()"
              [initials]="initials()" [menuLabel]="texts.accountMenu"
            >
              <gds-menu-item icon="log-out" [label]="texts.signOut" tone="danger" (select)="onLogout()" />
            </gds-user-menu>
          }
        </div>
      </gds-topbar>

      <gds-sidebar
        gdsSidebar [navLabel]="texts.navigation" [collapseLabel]="texts.collapseMenu"
        [expandLabel]="texts.expandMenu" [closeLabel]="texts.closeMenu"
      >
        <gds-nav-group>
          @for (item of visibleNavItems(); track item.route) {
            <gds-nav-item [icon]="item.icon" [label]="item.label" [link]="item.route" [exact]="item.route === '/dashboard'" />
          }
        </gds-nav-group>
      </gds-sidebar>

      <div class="p-4 md:p-6">
        <router-outlet />
      </div>
    </gds-shell>

    <gds-toast-host [closeLabel]="texts.close" />

    <!-- Hôtes PrimeNG transitoires (écrans non encore migrés) -->
    <p-toast position="top-right" [breakpoints]="{ '768px': { width: '100%', right: '0', left: '0' } }" />
    <p-confirmDialog [style]="{ width: '28rem' }" acceptLabel="Confirmer" rejectLabel="Annuler" acceptButtonStyleClass="p-button-danger" />
  `,
})
export class MainLayoutComponent {
  protected readonly texts = inject(GT_TEXTS);
  private readonly authService = inject(AuthService);

  protected readonly currentUser = currentUser;
  protected readonly isSuperAdmin = hasAnyRole(SystemRole.SUPER_ADMIN);

  /** Tenant sélectionné dans le switcher (valeur lue dans le localStorage). */
  protected selectedTenant: string = localStorage.getItem('ct_tenant_override') ?? '';

  /** Liste simulée des tenants disponibles — à remplacer par un appel API. */
  protected readonly tenants = [
    { label: 'Saint-Luc', value: 'saintluc' },
    { label: 'CHU Liège', value: 'chu-liege' },
    { label: 'UZ Gent', value: 'uz-gent' },
    { label: 'Demo', value: 'demo' },
  ];

  private readonly allNavItems: NavEntry[] = [
    { label: 'Tableau de bord', icon: 'home', route: '/dashboard' },
    { label: 'Études', icon: 'clipboard-list', route: '/studies' },
    { label: 'Éthique (CE)', icon: 'file-check', route: '/ethics',
      roles: [SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
    { label: 'CTC', icon: 'activity', route: '/ctc',
      roles: [SystemRole.CTC_DESK, SystemRole.CTC_CRA, SystemRole.CTC_PM, SystemRole.CTC_COFI, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
    { label: 'Pharmacie', icon: 'package', route: '/pharmacy',
      roles: [SystemRole.PHARMACIST, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
    { label: 'Facturation', icon: 'credit-card', route: '/billing',
      roles: [SystemRole.CTC_COFI, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
    { label: 'Échanges externes', icon: 'external-link', route: '/exchange',
      roles: [SystemRole.EXTERNAL, SystemRole.INVESTIGATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
    { label: 'Documents', icon: 'file-text', route: '/documents' },
    { label: 'Notifications', icon: 'bell', route: '/notifications' },
    { label: 'Administration', icon: 'settings', route: '/admin',
      roles: [SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
  ];

  /** Entrées filtrées selon les rôles de l'utilisateur courant. */
  protected readonly visibleNavItems = computed(() =>
    this.allNavItems.filter(item => !item.roles?.length || hasAnyRole(...item.roles)()));

  /** Initiales de l'utilisateur pour l'avatar. */
  protected readonly initials = computed(() => {
    const user = currentUser();
    if (!user) return '?';
    const first = user.firstName?.charAt(0) ?? '';
    const last = user.lastName?.charAt(0) ?? '';
    return `${first}${last}`.toUpperCase() || user.email.charAt(0).toUpperCase();
  });

  /** Rôle principal, affiché sous le nom. */
  protected firstRole(): string {
    const roles = currentUser()?.roles ?? [];
    return roles.length ? roles[0].replace('ROLE_', '').replace(/_/g, ' ') : (currentUser()?.email ?? '');
  }

  /** Déclenche la déconnexion. */
  protected onLogout(): void {
    this.authService.logout();
  }

  /**
   * Changement de tenant (SUPER_ADMIN) : mémorise l'override lu par l'intercepteur
   * puis recharge la page pour réinitialiser le contexte.
   */
  protected onTenantChange(tenantId: string): void {
    if (!tenantId) return;
    localStorage.setItem('ct_tenant_override', tenantId);
    window.location.reload();
  }
}
