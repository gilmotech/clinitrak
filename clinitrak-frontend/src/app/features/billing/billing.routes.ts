import { Routes } from '@angular/router';

/** Routes du module Facturation. */
export const BILLING_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./invoice-list/invoice-list.component').then(m => m.InvoiceListComponent),
    title: 'CliniTrak — Facturation',
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./invoice-form/invoice-form.component').then(m => m.InvoiceFormComponent),
    title: 'CliniTrak — Nouvelle facture',
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./billing-settings/billing-settings.component').then(m => m.BillingSettingsComponent),
    title: 'CliniTrak — Paramètres de facturation',
  },
  {
    path: 'exports',
    loadComponent: () =>
      import('./export-profiles/export-profiles.component').then(m => m.ExportProfilesComponent),
    title: 'CliniTrak — Profils d’export',
  },
  {
    path: ':id/edit',
    loadComponent: () =>
      import('./invoice-form/invoice-form.component').then(m => m.InvoiceFormComponent),
    title: 'CliniTrak — Modifier la facture',
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./invoice-detail/invoice-detail.component').then(m => m.InvoiceDetailComponent),
    title: 'CliniTrak — Facture',
  },
];
