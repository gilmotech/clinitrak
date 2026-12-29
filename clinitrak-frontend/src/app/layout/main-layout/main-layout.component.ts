import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { GdsIcon, GdsIconName, GdsNavGroup, GdsNavItem, GdsSelect } from '@gilmotech/design-system';
import { GtAppShell, GtNavSection, GtUser } from '@gilmotech/design-system/app';
import { OfflineBannerComponent } from '../../shared/components/offline-banner/offline-banner.component';
import { NotificationPanelComponent } from '../../shared/components/notification-panel/notification-panel.component';
import { currentUser, hasAnyRole, hasModule } from '../../core/store/auth.store';
import { ModuleCode, SystemRole } from '../../core/models/user.model';
import { EXCHANGE_STAFF_ROLES } from '../../features/exchange-requests/exchange-requests.permissions';
import { AuthService } from '../../core/services/auth.service';
import { TenantLinksService } from '../../core/services/tenant-links.service';

/** Entrée de navigation de la sidebar. */
interface NavEntry {
  label: string;
  icon: GdsIconName;
  route: string;
  /** Rôles autorisés — absent ou vide = tous les utilisateurs connectés. */
  roles?: SystemRole[];
  /** Module vendable requis : absent = toujours proposé (claim JWT {@code modules}). */
  module?: ModuleCode;
}

/**
 * Layout principal de CliniTrak, bâti sur le shell du design system Gilmotech.
 *
 * <p>Structure : {@code gt-app-shell} (barre bleue, menu bleu foncé plein hauteur, tiroir mobile) avec le tenant switcher
 * SUPER_ADMIN, la cloche de notifications, la navigation filtrée par rôles, le contenu routé et l'hôte de toasts.
 * */
@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    RouterOutlet, FormsModule,
    GtAppShell, GdsSelect, GdsIcon, GdsNavGroup, GdsNavItem,
    OfflineBannerComponent, NotificationPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <app-offline-banner />

    <gt-app-shell
      appName="CliniTrak" [navigation]="navigation()" [user]="shellUser()" (logout)="onLogout()"
    >
      <gds-icon gtTopbarLogo name="activity" [size]="28" class="text-white" aria-hidden="true" />

      @if (isSuperAdmin()) {
        <gds-select
          gtTopbarLead class="hidden w-44 md:block"
          appearance="on-brand" size="sm"
          ariaLabel="Changer de tenant" placeholder="Changer de tenant"
          [options]="tenants" optionLabel="label" optionValue="value"
          [ngModel]="selectedTenant" (ngModelChange)="onTenantChange($event)"
        />
      }

      <app-notification-panel gtTopbarActions />

      @if (links.dataCollectUrl(); as url) {
        <!-- Lien externe : ouvert dans un nouvel onglet, sans référent ni accès à la fenêtre d'origine. -->
        <gds-nav-group gtSidebarFooter>
          <gds-nav-item icon="external-link" label="DataCollect" (select)="openExternal(url)" />
        </gds-nav-group>
      }

      <div class="p-4 md:p-6">
        <router-outlet />
      </div>
    </gt-app-shell>
  `,
})
export class MainLayoutComponent {
  private readonly authService = inject(AuthService);
  protected readonly links = inject(TenantLinksService);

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
      roles: [SystemRole.CTC_DESK, SystemRole.CTC_CRA, SystemRole.CTC_PM, SystemRole.CTC_COFI, SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
    { label: 'Pharmacie', icon: 'package', route: '/pharmacy',
      roles: [SystemRole.PHARMACIST, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
    { label: 'Facturation', icon: 'credit-card', route: '/billing',
      roles: [SystemRole.CTC_COFI, SystemRole.CTC_PM, SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN, SystemRole.PHARMACIST, SystemRole.CE_SECRETARY, SystemRole.CE_COORDINATOR] },
    { label: 'Demandes d\'échange', icon: 'inbox', route: '/exchange-requests',
      roles: EXCHANGE_STAFF_ROLES, module: ModuleCode.EXCHANGE },
    { label: 'Échanges externes', icon: 'external-link', route: '/exchange',
      roles: [SystemRole.EXTERNAL, SystemRole.INVESTIGATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN], module: ModuleCode.EXCHANGE },
    { label: 'Documents', icon: 'file-text', route: '/documents' },
    { label: 'Administration', icon: 'settings', route: '/admin',
      roles: [SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
    { label: 'Entités d\'échange', icon: 'building', route: '/admin/exchange-destinations',
      roles: [SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN], module: ModuleCode.EXCHANGE },
    { label: 'Liens externes', icon: 'link', route: '/admin/links',
      roles: [SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN] },
  ];

  /** Entrées filtrées selon les rôles de l'utilisateur courant. */
  protected readonly visibleNavItems = computed(() =>
    this.allNavItems.filter(item => (!item.roles?.length || hasAnyRole(...item.roles)()) && (!item.module || hasModule(item.module))));

  /** Navigation au format du shell (une seule section, sans titre). */
  protected readonly navigation = computed<GtNavSection[]>(() => [{
    label: '',
    items: this.visibleNavItems().map(i => ({ label: i.label, icon: i.icon, link: i.route, exact: i.route === '/dashboard' })),
  }]);

  /** Utilisateur du menu du compte (nom + rôle principal). */
  protected readonly shellUser = computed<GtUser | null>(() => {
    const u = currentUser();
    return u ? { name: u.displayName, email: this.firstRole() } : null;
  });

  /** Rôle principal, affiché sous le nom. */
  protected firstRole(): string {
    const roles = currentUser()?.roles ?? [];
    return roles.length ? roles[0].replace('ROLE_', '').replace(/_/g, ' ') : (currentUser()?.email ?? '');
  }

  /** Charge les liens externes de l'établissement (DataCollect) pour le menu. */
  constructor() {
    this.links.load();
  }

  /**
   * Ouvre un lien externe dans un nouvel onglet (noopener + noreferrer).
   *
   * @param url adresse validée par le serveur
   */
  protected openExternal(url: string): void {
    window.open(url, '_blank', 'noopener,noreferrer');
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
