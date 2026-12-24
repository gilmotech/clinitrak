import { test, expect } from '@playwright/test';
import { mockApi, seedSession } from './support';

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const STUDY = '3f2a9c10-7b1d-4e55-9a21-0c4d8e6f1b22';

const STOCKS = [
  { id: 's1', drugId: 'd1', drugName: 'Pembrolizumab 100 mg', studyId: STUDY, quantity: 42, unit: 'flacons', receivedDate: inDays(-60), expiryDate: inDays(5), batchNumber: 'LOT-2026-001', location: 'Réfrigérateur 2', status: 'AVAILABLE', statusLabel: 'Disponible', createdAt: inDays(-60) },
  { id: 's2', drugId: 'd2', drugName: 'Atorvastatine 20 mg', studyId: STUDY, quantity: 1200, unit: 'comprimés', receivedDate: inDays(-30), expiryDate: inDays(20), batchNumber: 'LOT-2026-014', location: 'Armoire A', status: 'QUARANTINE', statusLabel: 'Quarantaine', createdAt: inDays(-30) },
  { id: 's3', drugId: 'd3', drugName: 'Placebo gélule', studyId: STUDY, quantity: 300, unit: 'gélules', receivedDate: inDays(-10), expiryDate: inDays(400), batchNumber: 'LOT-2026-020', status: 'DISPENSED', statusLabel: 'Dispensé', createdAt: inDays(-10) },
  { id: 's4', drugId: 'd4', drugName: 'Insuline glargine', studyId: STUDY, quantity: 8, unit: 'stylos', receivedDate: inDays(-90), expiryDate: inDays(200), batchNumber: 'LOT-2025-088', location: 'Réfrigérateur 1', status: 'DESTROYED', statusLabel: 'Détruit', createdAt: inDays(-90) },
];

const ALERTS = [
  { type: 'EXPIRY_7', typeLabel: 'Péremption J-7', studyId: STUDY, drugName: 'Pembrolizumab 100 mg', detail: 'Expire dans 5 jours (LOT-2026-001)', alertDate: inDays(0) },
  { type: 'EXPIRY_30', typeLabel: 'Péremption J-30', studyId: STUDY, drugName: 'Atorvastatine 20 mg', detail: 'Expire dans 20 jours (LOT-2026-014)', alertDate: inDays(0) },
  { type: 'LOW_STOCK', typeLabel: 'Stock faible', studyId: STUDY, drugName: 'Insuline glargine', detail: '8 stylos restants', alertDate: inDays(0) },
  { type: 'QUARANTINE', typeLabel: 'Quarantaine', studyId: STUDY, drugName: 'Atorvastatine 20 mg', detail: 'Lot en attente de libération', alertDate: inDays(0) },
];

const DASHBOARD = {
  totalDrugs: 14, availableStocks: 9, lowStockCount: 2, expiringIn30Days: 3, pendingDispensations: 5, openUnblindings: 1,
  urgentAlerts: [ALERTS[0], ALERTS[2]],
};

const DRUGS = [
  { id: 'd1', studyId: STUDY, drugName: 'Pembrolizumab', form: 'INJECTION', formLabel: 'Injectable', category: 'IMP', categoryLabel: 'IMP', regulatoryStatus: 'APPROVED', regulatoryStatusLabel: 'Approuvé', createdAt: inDays(-100) },
  { id: 'd2', studyId: STUDY, drugName: 'Atorvastatine', form: 'TABLET', formLabel: 'Comprimé', category: 'NIMP', categoryLabel: 'Non-IMP', regulatoryStatus: 'APPROVED', regulatoryStatusLabel: 'Approuvé', createdAt: inDays(-100) },
];

const DISPENSATIONS = [
  { id: 'x1', drugId: 'd1', drugName: 'Pembrolizumab', studyId: STUDY, patientCode: 'PAT-001', dispensationDate: inDays(-14), pharmacistId: 'ph-1', prescriberId: 'pr-1', quantity: 2, visitNumber: 'V2', notes: 'Pas d\'effet indésirable', createdAt: inDays(-14) },
  { id: 'x2', drugId: 'd2', drugName: 'Atorvastatine', studyId: STUDY, patientCode: 'PAT-001', dispensationDate: inDays(-28), pharmacistId: 'ph-1', prescriberId: 'pr-1', quantity: 30, visitNumber: 'V1', createdAt: inDays(-28) },
];

const MOCKS = {
  '/v1/pharmacy/dashboard': DASHBOARD,
  '/v1/pharmacy/alerts': { alerts: ALERTS, criticalCount: 1 },
  '/v1/pharmacy/stocks': STOCKS,
  '/v1/pharmacy/drugs': DRUGS,
  '/v1/pharmacy/dispensations': DISPENSATIONS,
};

for (const theme of ['light', 'dark'] as const) {
  test.describe(`pharmacie en thème ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await seedSession(page, theme);
      await mockApi(page, MOCKS);
    });

    test('tableau de bord', async ({ page }) => {
      await page.goto('/pharmacy');
      await expect(page.getByRole('heading', { name: 'Pharmacie', exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Alertes urgentes' })).toBeVisible();
      await expect(page.getByText('Stocks faibles')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/pharmacy-dashboard-${theme}.png`, fullPage: true });
    });

    test('stocks', async ({ page }) => {
      await page.goto('/pharmacy/stocks');
      await expect(page.getByRole('heading', { name: 'Stocks de médicaments' })).toBeVisible();
      await expect(page.getByText('Pembrolizumab 100 mg')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/pharmacy-stocks-${theme}.png`, fullPage: true });
      await page.getByRole('button', { name: 'Changer le statut' }).first().click();
      await expect(page.getByRole('dialog', { name: 'Changer le statut du stock' })).toBeVisible();
      await page.screenshot({ path: `e2e/.results/pharmacy-stocks-modale-${theme}.png` });
    });

    test('alertes', async ({ page }) => {
      await page.goto('/pharmacy/alerts');
      await expect(page.getByRole('heading', { name: 'Péremptions dans 7 jours' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Articles en quarantaine' })).toBeVisible();
      await page.screenshot({ path: `e2e/.results/pharmacy-alertes-${theme}.png`, fullPage: true });
    });

    test('rapports', async ({ page }) => {
      await page.goto('/pharmacy/reports');
      await expect(page.getByRole('heading', { name: 'Rapports pharmacie' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Télécharger le rapport PDF/ })).toBeVisible();
      await page.screenshot({ path: `e2e/.results/pharmacy-rapports-${theme}.png`, fullPage: true });
    });

    test('réception de stock', async ({ page }) => {
      await page.goto('/pharmacy/receive');
      await expect(page.getByRole('heading', { name: 'Réception de stock' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Import CSV / XLSX' })).toBeVisible();
      await page.screenshot({ path: `e2e/.results/pharmacy-reception-${theme}.png`, fullPage: true });
    });

    test('dispensation', async ({ page }) => {
      await page.goto('/pharmacy/dispensations');
      await expect(page.getByRole('heading', { name: 'Nouvelle dispensation' })).toBeVisible();
      await page.getByLabel('Code patient').fill('PAT-001');
      await expect(page.getByRole('heading', { name: /Dernières dispensations — PAT-001/ })).toBeVisible();
      await page.screenshot({ path: `e2e/.results/pharmacy-dispensation-${theme}.png`, fullPage: true });
    });

    test('levée d\'aveugle d\'urgence', async ({ page }) => {
      await page.goto('/pharmacy/emergency');
      await expect(page.getByRole('heading', { name: 'Levées d\'aveugle d\'urgence' })).toBeVisible();
      await page.screenshot({ path: `e2e/.results/pharmacy-aveugle-${theme}.png`, fullPage: true });
      await page.getByRole('button', { name: 'Nouvelle levée d\'aveugle' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await dialog.getByLabel('ID Étude').fill(STUDY);
      await dialog.getByLabel('Code patient').fill('PAT-007');
      await dialog.getByLabel('Demandeur').fill('Dr Martin');
      await dialog.getByLabel('Raison médicale').fill('Réaction anaphylactique sévère');
      await page.screenshot({ path: `e2e/.results/pharmacy-aveugle-etape1-${theme}.png` });
      await dialog.getByRole('button', { name: 'Suivant' }).click();
      await expect(dialog.getByText('Attention — action irréversible')).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Confirmer la levée' })).toBeDisabled();
      await page.screenshot({ path: `e2e/.results/pharmacy-aveugle-etape2-${theme}.png` });
    });
  });
}
