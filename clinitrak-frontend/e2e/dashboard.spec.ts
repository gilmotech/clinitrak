import { test, expect } from '@playwright/test';
import { EMPTY_PAGE, mockApi, seedSession } from './support';

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

/** Données réalistes des endpoints appelés par DashboardService. */
const DASHBOARD_MOCKS = {
  '/v1/studies/statistics': {
    totalStudies: 42, draftStudies: 6, ongoingStudies: 21, approvedStudies: 8, closedStudies: 7,
    sponsorCuslStudies: 12, byTherapeuticArea: { Oncologie: 15, Cardiologie: 11 }, byPhase: { II: 14, III: 20 },
  },
  '/v1/ethics/dashboard': { pendingSubmissions: 9, urgentDeadlines: 3, averageProcessingDays: 18 },
  '/v1/ctc/dashboard': { activeDossiers: 11, pendingManufacturing: 2 },
  '/v1/pharmacy/dashboard': { dispensationsToday: 7, criticalStock: 1 },
};

const NOTIFICATIONS = {
  ...EMPTY_PAGE,
  totalElements: 6,
  content: [
    { id: 'n1', type: 'STOCK_ALERT', subject: 'Stock critique — Pembrolizumab', message: 'Le stock passe sous le seuil de 10 unités.', read: false, createdAt: ago(5) },
    { id: 'n2', type: 'MEETING_REMINDER', subject: 'Comité d’éthique demain', message: 'Séance mensuelle à 9 h 00, salle B12.', read: false, createdAt: ago(90) },
    { id: 'n3', type: 'ETHICS_DECISION', subject: 'Avis favorable — CARDIO-2024-07', message: 'Le comité a rendu un avis favorable avec réserves mineures.', read: true, createdAt: ago(600) },
    { id: 'n4', type: 'CTC_STATUS', subject: 'Dossier CTC-114 libéré', message: 'Le lot CAR-T a été libéré par la qualité.', read: true, createdAt: ago(1500) },
    { id: 'n5', type: 'EXPIRY_WARNING', subject: 'Lot expirant sous 30 jours', message: 'Le lot L-2291 expire le mois prochain.', read: true, createdAt: ago(3000) },
    { id: 'n6', type: 'SYSTEM', subject: 'Maintenance planifiée', message: 'Une maintenance aura lieu dimanche à 2 h 00.', read: true, createdAt: ago(5000) },
  ],
};

for (const theme of ['light', 'dark'] as const) {
  test(`tableau de bord en thème ${theme}`, async ({ page }) => {
    await seedSession(page, theme);
    await mockApi(page, DASHBOARD_MOCKS);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: /Marie/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tâches urgentes' })).toBeVisible();
    await expect(page.getByText('Approbation amendement — CARDIO-2024-07')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Échéances cliniques' })).toBeVisible();
    await expect(page.getByText('Clôture inclusions — CARDIO-2024-07')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Études cliniques' })).toBeVisible();
    await page.waitForTimeout(1200); // fin de l'animation des compteurs
    await page.screenshot({ path: `e2e/.results/dashboard-dashboard-${theme}.png`, fullPage: true });
    await page.getByRole('heading', { name: 'Échéances cliniques' }).scrollIntoViewIfNeeded();
    await page.getByText('Renouvellement annuel assurance essai — NEURO-02').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `e2e/.results/dashboard-dashboard-bas-${theme}.png` });
  });

  test(`facturation en thème ${theme}`, async ({ page }) => {
    await seedSession(page, theme);
    await mockApi(page);
    await page.goto('/billing');
    await expect(page.getByRole('heading', { name: 'Module Facturation' })).toBeVisible();
    await page.screenshot({ path: `e2e/.results/dashboard-billing-${theme}.png` });
  });

  test(`notifications en thème ${theme}`, async ({ page }) => {
    await seedSession(page, theme);
    await mockApi(page, { '/v1/notifications/my': NOTIFICATIONS });
    await page.goto('/notifications');
    await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
    await expect(page.getByText('Stock critique — Pembrolizumab')).toBeVisible();
    await expect(page.getByText('Maintenance planifiée')).toBeVisible();
    await page.screenshot({ path: `e2e/.results/dashboard-notifications-${theme}.png`, fullPage: true });
  });
}
