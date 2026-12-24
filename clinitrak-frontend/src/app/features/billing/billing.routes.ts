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
