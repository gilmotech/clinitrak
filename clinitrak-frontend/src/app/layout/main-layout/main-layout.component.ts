import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { GdsIcon, GdsIconName, GdsSelect } from '@gilmotech/design-system';
import { GtAppShell, GtNavSection, GtUser } from '@gilmotech/design-system/app';
import { OfflineBannerComponent } from '../../shared/components/offline-banner/offline-banner.component';
import { NotificationPanelComponent } from '../../shared/components/notification-panel/notification-panel.component';
import { currentUser, hasAnyRole, hasModule } from '../../core/store/auth.store';
import { SystemRole } from '../../core/models/user.model';
import { toShellItem, visibleNavEntries } from './nav-entries';
import { AuthService } from '../../core/services/auth.service';
import { TenantLinksService } from '../../core/services/tenant-links.service';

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
    GtAppShell, GdsSelect, GdsIcon,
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


  /** Entrées filtrées selon les rôles de l'utilisateur et les modules souscrits par l'établissement. */
  protected readonly visibleNavItems = computed(() =>
    visibleNavEntries(roles => hasAnyRole(...roles)(), hasModule));

  /** Navigation au format du shell (une seule section, sans titre). */
  protected readonly navigation = computed<GtNavSection[]>(() => [{
    label: '',
    items: [
      ...this.visibleNavItems().map(toShellItem),
      // Lien externe (nouvel onglet, sans référent) : seulement si l'adresse est renseignée.
      ...(this.links.dataCollectUrl()
        ? [{ label: 'DataCollect', icon: 'external-link' as GdsIconName, href: this.links.dataCollectUrl()! }]
        : []),
    ],
  }]);

  /** Utilisateur du menu du compte (nom + rôle principal). */
  protected readonly shellUser = computed<GtUser | null>(() => {
    const u = currentUser();
    return u ? { name: u.displayName || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || '', email: this.firstRole() } : null;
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
