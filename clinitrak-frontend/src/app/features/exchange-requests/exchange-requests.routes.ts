import { Routes } from '@angular/router';

/**
 * Routes du traitement des demandes d'échange par le personnel (lazy).
 *
 * <ul>
 *   <li>{@code /exchange-requests}      — liste filtrable</li>
 *   <li>{@code /exchange-requests/:id}  — détail, messagerie et traitement</li>
 * </ul>
 */
export const EXCHANGE_REQUESTS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./exchange-request-list/exchange-request-list.component').then(m => m.ExchangeRequestListComponent),
    title: 'CliniTrak — Demandes d\'échange',
  },
  {
    path: ':id',
    loadComponent: () => import('./exchange-request-detail/exchange-request-detail.component').then(m => m.ExchangeRequestDetailComponent),
    title: 'CliniTrak — Demande d\'échange',
  },
];
