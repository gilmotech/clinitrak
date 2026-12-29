import { Routes } from '@angular/router';
import { moduleGuard } from '../../core/guards/module.guard';
import { ModuleCode } from '../../core/models/user.model';

/**
 * Routes du module CTC (Clinical Trial Center), chargées en lazy loading.
 *
 * <p>Toutes les routes utilisent {@code loadComponent} pour garantir le lazy loading
 * et réduire la taille du bundle initial.
 */
export const CTC_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./ctc-dashboard/ctc-dashboard.component').then(m => m.CTCDashboardComponent),
    title: 'CliniTrak — CTC',
  },
  {
    path: 'desk-requests',
    canActivate: [moduleGuard],
    data: { module: ModuleCode.CTC_TRIALDESK },
    loadComponent: () =>
      import('./desk-request-list/desk-request-list.component').then(m => m.DeskRequestListComponent),
    title: 'CliniTrak — Demandes guichet',
  },
  {
    path: 'monitoring',
    canActivate: [moduleGuard],
    data: { module: ModuleCode.CTC_MONITORING },
    loadComponent: () =>
      import('./monitoring-plan/monitoring-plan.component').then(m => m.MonitoringPlanComponent),
    title: 'CliniTrak — Plan de monitoring',
  },
  {
    path: 'financials',
    canActivate: [moduleGuard],
    data: { module: ModuleCode.CTC_FINANCE },
    loadComponent: () =>
      import('./financial-dashboard/financial-dashboard.component').then(m => m.FinancialDashboardComponent),
    title: 'CliniTrak — Contrats financiers',
  },
  {
    path: 'quality',
    canActivate: [moduleGuard],
    data: { module: ModuleCode.CTC_QUALITY },
    loadComponent: () =>
      import('./quality-tracker/quality-tracker.component').then(m => m.QualityTrackerComponent),
    title: 'CliniTrak — Qualité',
  },
  {
    path: 'sponsor-studies',
    loadComponent: () =>
      import('./sponsor-study-dashboard/sponsor-study-dashboard.component').then(m => m.SponsorStudyDashboardComponent),
    title: 'CliniTrak — Études promoteur',
  },
  {
    path: 'sponsor-studies/new',
    loadComponent: () =>
      import('./sponsor-study-form/sponsor-study-form.component').then(m => m.SponsorStudyFormComponent),
    title: 'CliniTrak — Nouvelle étude promoteur',
  },
  {
    path: 'sponsor-studies/:id',
    loadComponent: () =>
      import('./sponsor-study-form/sponsor-study-form.component').then(m => m.SponsorStudyFormComponent),
    title: 'CliniTrak — Dossier CTC',
  },
  {
    path: 'statistics',
    canActivate: [moduleGuard],
    data: { module: ModuleCode.CTC_STATISTICS },
    loadComponent: () =>
      import('./statistics-request-form/statistics-request-form.component').then(m => m.StatisticsRequestFormComponent),
    title: 'CliniTrak — Statistiques',
  },
  {
    path: 'study/:studyId',
    loadComponent: () =>
      import('./ctc-study-detail/ctc-study-detail.component').then(m => m.CTCStudyDetailComponent),
    title: 'CliniTrak — Détail étude CTC',
  },
  {
    path: 'study/:studyId/timeline',
    loadComponent: () =>
      import('./study-timeline/study-timeline.component').then(m => m.StudyTimelineComponent),
    title: 'CliniTrak — Timeline étude',
  },
];
