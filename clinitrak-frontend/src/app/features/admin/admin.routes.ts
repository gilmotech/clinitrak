import { Routes } from '@angular/router';
import { moduleGuard } from '../../core/guards/module.guard';
import { ModuleCode } from '../../core/models/user.model';

/**
 * Routes du module Admin (administration multi-tenant).
 *
 * <p>Protégées par authGuard + roleGuard (ROLE_SUPER_ADMIN) dans app.routes.ts.
 * Chaque composant est chargé de manière lazy via loadComponent.
 */
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./system-dashboard/system-dashboard.component').then(m => m.SystemDashboardComponent),
    title: 'CliniTrak — Tableau de bord système',
  },
  {
    path: 'tenants',
    loadComponent: () =>
      import('./tenant-list/tenant-list.component').then(m => m.TenantListComponent),
    title: 'CliniTrak — Gestion des tenants',
  },
  {
    path: 'tenants/:id/config',
    loadComponent: () =>
      import('./tenant-config/tenant-config.component').then(m => m.TenantConfigComponent),
    title: 'CliniTrak — Configuration tenant',
  },
  {
    path: 'users',
    loadComponent: () =>
      import('./user-management/user-management.component').then(m => m.UserManagementComponent),
    title: 'CliniTrak — Gestion des utilisateurs',
  },
  {
    path: 'personalization',
    loadComponent: () =>
      import('./personalization/personalization.component').then(m => m.PersonalizationComponent),
    title: 'CliniTrak — Personnalisation',
    children: [
      { path: '', redirectTo: 'labels', pathMatch: 'full' },
      {
        path: 'labels',
        loadComponent: () => import('./labels/labels-admin.component').then(m => m.LabelsAdminComponent),
        title: 'CliniTrak — Libellés',
      },
      {
        path: 'fields',
        loadComponent: () => import('./custom-fields/custom-fields-admin.component').then(m => m.CustomFieldsAdminComponent),
        title: 'CliniTrak — Champs configurables',
      },
    ],
  },
  {
    path: 'exchange-destinations',
    loadComponent: () =>
      import('./exchange-destinations/exchange-destinations-admin.component').then(m => m.ExchangeDestinationsAdminComponent),
    canActivate: [moduleGuard],
    data: { module: ModuleCode.EXCHANGE },
    title: 'CliniTrak — Entités d\'échange',
  },
  {
    path: 'links',
    loadComponent: () => import('./links/links-admin.component').then(m => m.LinksAdminComponent),
    title: 'CliniTrak — Liens externes',
  },
  { path: 'labels', redirectTo: 'personalization/labels', pathMatch: 'full' },
  {
    path: 'audit',
    loadComponent: () =>
      import('./audit-log-viewer/audit-log-viewer.component').then(m => m.AuditLogViewerComponent),
    title: 'CliniTrak — Journal d\'audit',
  },
];
