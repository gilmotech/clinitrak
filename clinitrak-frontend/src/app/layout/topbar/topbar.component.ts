import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ButtonModule } from 'primeng/button';
import { DropdownModule } from 'primeng/dropdown';
import { TooltipModule } from 'primeng/tooltip';
import { FormsModule } from '@angular/forms';
import { currentUser, hasAnyRole } from '../../core/store/auth.store';
import { SystemRole } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';
import { NotificationPanelComponent } from '../../shared/components/notification-panel/notification-panel.component';

/** Option de tenant pour le switcher SUPER_ADMIN. */
interface TenantOption {
  label: string;
  value: string;
}

/**
 * Barre superieure de l'application CliniTrak.
 *
 * <p>Contient :
 * <ul>
 *   <li>Titre de la page</li>
 *   <li>Panneau de notifications SSE avec badge non-lu</li>
 *   <li>TenantSwitcher (visible uniquement pour SUPER_ADMIN)</li>
 *   <li>Menu utilisateur (nom, role, deconnexion)</li>
 * </ul>
 */
@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [
    RouterLink,
    ButtonModule,
    DropdownModule,
    TooltipModule,
    FormsModule,
    NotificationPanelComponent
],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <header class="flex items-center justify-between h-16 px-6
                   bg-white border-b border-gray-200 shadow-sm relative z-40">

      <!-- Titre de la page -->
      <div class="flex items-center gap-2">
        <h1 class="text-lg font-semibold text-gray-800">CliniTrak</h1>
        <span class="text-gray-400">/</span>
        <span class="text-sm text-gray-500">Tableau de bord</span>
      </div>

      <!-- Actions droite -->
      <div class="flex items-center gap-2">

        <!-- TenantSwitcher — visible uniquement pour SUPER_ADMIN -->
        @if (isSuperAdmin()) {
          <div class="flex items-center gap-2 mr-2">
            <i class="pi pi-building text-gray-400 text-sm"></i>
            <p-dropdown
              [options]="availableTenants()"
              [(ngModel)]="selectedTenant"
              optionLabel="label"
              optionValue="value"
              placeholder="Changer de tenant"
              styleClass="text-sm !h-8 !min-w-[160px]"
              (onChange)="onTenantChange($event.value)"
              [pTooltip]="'Basculer vers un autre tenant'"
              tooltipPosition="bottom"
            />
          </div>
        }

        <!-- Panneau de notifications -->
        <app-notification-panel />

        <!-- Separateur -->
        <div class="w-px h-6 bg-gray-200 mx-1"></div>

        <!-- Menu utilisateur -->
        <div class="flex items-center gap-2">
          <!-- Avatar avec initiales -->
          <div class="w-8 h-8 rounded-full bg-blue-500
                      flex items-center justify-center
                      text-white text-sm font-bold flex-shrink-0">
            {{ initials() }}
          </div>

          <!-- Nom et role (masques sur mobile) -->
          <div class="hidden md:block">
            <p class="text-sm font-medium text-gray-700 leading-tight">
              {{ currentUser()?.displayName }}
            </p>
            <p class="text-xs text-gray-500 leading-tight">{{ firstRole() }}</p>
          </div>

          <!-- Bouton deconnexion -->
          <button
            (click)="onLogout()"
            class="ml-1 p-2 text-gray-500 hover:text-red-600
                   hover:bg-red-50 rounded-lg transition-colors"
            title="Deconnexion"
          >
            <i class="pi pi-sign-out text-lg"></i>
          </button>
        </div>
      </div>
    </header>
  `,
})
export class TopbarComponent {

  private readonly authService = inject(AuthService);

  protected readonly currentUser = currentUser;
  protected readonly isSuperAdmin = hasAnyRole(SystemRole.SUPER_ADMIN);

  /** Tenant actuellement selectionne dans le switcher. */
  protected selectedTenant: string = '';

  /** Liste simulee des tenants disponibles — a remplacer par un appel API. */
  protected readonly availableTenants = computed<TenantOption[]>(() => {
    if (!this.isSuperAdmin()) return [];
    return [
      { label: 'Saint-Luc', value: 'saintluc' },
      { label: 'CHU Liege', value: 'chu-liege' },
      { label: 'UZ Gent', value: 'uz-gent' },
      { label: 'Demo', value: 'demo' },
    ];
  });

  /** Indicateur de chargement du switcher de tenant. */
  protected readonly isSwitchingTenant = signal(false);

  /** Initiales de l'utilisateur pour l'avatar. */
  protected initials(): string {
    const user = currentUser();
    if (!user) return '?';
    const first = user.firstName?.charAt(0) ?? '';
    const last = user.lastName?.charAt(0) ?? '';
    return `${first}${last}`.toUpperCase() || user.email.charAt(0).toUpperCase();
  }

  /** Role principal de l'utilisateur (affiche sous le nom). */
  protected firstRole(): string {
    const roles = currentUser()?.roles ?? [];
    if (roles.length === 0) return '';
    return roles[0].replace('ROLE_', '').replace(/_/g, ' ');
  }

  /** Declenche la deconnexion. */
  protected onLogout(): void {
    this.authService.logout();
  }

  /**
   * Gere le changement de tenant par le SUPER_ADMIN.
   *
   * <p>Met a jour le header X-Tenant-ID via le store ou le localStorage.
   * Recharge la page pour appliquer le nouveau contexte.
   *
   * @param tenantId Identifiant du tenant selectionne
   */
  protected onTenantChange(tenantId: string): void {
    if (!tenantId) return;
    this.isSwitchingTenant.set(true);
    // Stocke le tenant override dans localStorage — l'intercepteur le lira
    localStorage.setItem('ct_tenant_override', tenantId);
    // Recharge la page pour reinitialiser le contexte complet
    window.location.reload();
  }
}
