import { test, expect } from '@playwright/test';
import { mockApi, seedSession } from './support';

const day = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const STUDY = '3f2b8c1e-5d4a-4e7b-9c10-aa11bb22cc33';

/** Demandes guichet au format TrialDeskRequest. */
const REQUESTS = [
  { id: 'r1', studyId: STUDY, deskType: 'ACADEMIC', deskTypeLabel: 'Académique', requestDate: day(-2), requestorName: 'Dr Claire Martin',
    requestorEmail: 'claire.martin@example.test', requestorOrganization: 'Oncologie', requestType: 'NEW_STUDY', requestTypeLabel: 'Nouvelle étude',
    status: 'PENDING', statusLabel: 'En attente', priority: 'HIGH', priorityLabel: 'Haute', deadline: day(10), createdAt: day(-2) },
  { id: 'r2', studyId: STUDY, deskType: 'COMMERCIAL', deskTypeLabel: 'Commercial', requestDate: day(-5), requestorName: 'Julien Dubois',
    requestorEmail: 'j.dubois@example.test', requestorOrganization: 'Cardiologie', requestType: 'AMENDMENT', requestTypeLabel: 'Amendement',
    status: 'IN_PROGRESS', statusLabel: 'En cours', assignedTo: 'Sophie Leroy', priority: 'URGENT', priorityLabel: 'Urgent', deadline: day(3), createdAt: day(-5) },
  { id: 'r3', studyId: STUDY, deskType: 'ACADEMIC', deskTypeLabel: 'Académique', requestDate: day(-20), requestorName: 'Dr Paul Henry',
    requestorEmail: 'p.henry@example.test', requestorOrganization: 'Neurologie', requestType: 'CLOSURE', requestTypeLabel: 'Clôture',
    status: 'COMPLETED', statusLabel: 'Terminée', priority: 'LOW', priorityLabel: 'Basse', createdAt: day(-20) },
  { id: 'r4', studyId: STUDY, deskType: 'ACADEMIC', deskTypeLabel: 'Académique', requestDate: day(-30), requestorName: 'Anne Petit',
    requestorEmail: 'a.petit@example.test', requestorOrganization: 'Pédiatrie', requestType: 'EXTENSION', requestTypeLabel: 'Extension',
    status: 'REJECTED', statusLabel: 'Rejetée', priority: 'MEDIUM', priorityLabel: 'Moyenne', createdAt: day(-30) },
];

/** Données au format CTCDashboard. */
const DASHBOARD = {
  totalDeskRequests: 24, pendingRequests: 5, plannedVisits: 8, openQualityEvents: 6, criticalEvents: 2,
  activeContracts: 11, pendingStatistics: 3, sponsorStudies: 4, recentRequests: REQUESTS,
};

/** Contrats au format FinancialContract. */
const CONTRACTS = [
  { id: 'c1', studyId: STUDY, contractType: 'CONVENTION', contractTypeLabel: 'Convention', contractDate: day(-90), amount: 125000, currency: 'EUR',
    currencyLabel: 'EUR', status: 'ACTIVE', statusLabel: 'Actif', createdAt: day(-90) },
  { id: 'c2', studyId: STUDY, contractType: 'AMENDMENT', contractTypeLabel: 'Amendement', contractDate: day(-40), amount: 18500.5, currency: 'EUR',
    currencyLabel: 'EUR', status: 'DRAFT', statusLabel: 'Brouillon', createdAt: day(-40) },
  { id: 'c3', studyId: STUDY, contractType: 'SPONSOR', contractTypeLabel: 'Promoteur', contractDate: day(-200), amount: 64000, currency: 'EUR',
    currencyLabel: 'EUR', status: 'COMPLETED', statusLabel: 'Terminé', createdAt: day(-200) },
  { id: 'c4', studyId: STUDY, contractType: 'CONVENTION', contractTypeLabel: 'Convention', contractDate: day(-15), amount: 32000, currency: 'USD',
    currencyLabel: 'USD', status: 'CANCELLED', statusLabel: 'Annulé', createdAt: day(-15) },
];

/** Timeline au format StudyTimeline. */
const TIMELINE = {
  studyId: STUDY,
  events: [
    { studyId: STUDY, eventType: 'SAE', title: 'EIG déclaré — site 03', description: 'Hospitalisation d’un participant, lien avec le traitement à évaluer.', eventDate: day(-3), severity: 'CRITICAL' },
    { studyId: STUDY, eventType: 'DEVIATION', title: 'Déviation au protocole', description: 'Fenêtre de visite dépassée de deux jours.', eventDate: day(-9), severity: 'MEDIUM' },
    { studyId: STUDY, eventType: 'CAPA', title: 'Action corrective clôturée', description: 'Formation du personnel réalisée.', eventDate: day(-15), severity: 'LOW' },
    { studyId: STUDY, eventType: 'AUDIT', title: 'Audit interne', description: 'Revue des dossiers sources.', eventDate: day(-25), severity: 'HIGH' },
    { studyId: STUDY, eventType: 'VISIT', title: 'Visite de monitoring', description: 'Visite de routine, aucune remarque majeure.', eventDate: day(-30) },
    { studyId: STUDY, eventType: 'CONTRACT', title: 'Signature de la convention', eventDate: day(-60) },
    { studyId: STUDY, eventType: 'DESK', title: 'Demande guichet reçue', description: 'Nouvelle étude académique.', eventDate: day(-90) },
  ],
};

const MOCKS = {
  '/v1/ctc/dashboard': DASHBOARD,
  '/v1/ctc/desk-requests': REQUESTS,
  '/v1/ctc/financial-contracts': CONTRACTS,
  '/timeline': TIMELINE,
};

for (const theme of ['light', 'dark'] as const) {
  test(`CTC tableau de bord en thème ${theme}`, async ({ page }) => {
    await seedSession(page, theme);
    await mockApi(page, MOCKS);
    await page.goto('/ctc');
    await expect(page.getByRole('heading', { name: /Centre de Thérapie Clinique/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dernières demandes guichet' })).toBeVisible();
    await expect(page.getByText('Dr Claire Martin')).toBeVisible();
    await expect(page.getByText('2 événement(s) qualité critique(s) en cours')).toBeVisible();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `e2e/.results/ctc-1-dashboard-${theme}.png`, fullPage: true });
  });

  test(`CTC guichet en thème ${theme}`, async ({ page }) => {
    await seedSession(page, theme);
    await mockApi(page, MOCKS);
    await page.goto('/ctc/desk-requests');
    await expect(page.getByRole('heading', { name: 'Guichet CTC' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'En attente' })).toBeVisible();
    await expect(page.getByText('Julien Dubois')).toBeVisible();
    await page.screenshot({ path: `e2e/.results/ctc-1-guichet-${theme}.png`, fullPage: true });

    await page.getByRole('button', { name: 'Nouvelle demande' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog').getByLabel(/Nom du demandeur/)).toBeVisible();
    await page.screenshot({ path: `e2e/.results/ctc-1-guichet-creation-${theme}.png` });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: 'Assigner' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog').getByLabel(/Assigner à/)).toBeVisible();
    await page.screenshot({ path: `e2e/.results/ctc-1-guichet-assignation-${theme}.png` });
  });

  test(`CTC contrats financiers en thème ${theme}`, async ({ page }) => {
    await seedSession(page, theme);
    await mockApi(page, MOCKS);
    await page.goto('/ctc/financials');
    await expect(page.getByRole('heading', { name: 'Contrats financiers' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Répartition par statut' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Contrats financiers' })).toBeVisible();
    await expect(page.getByText('Brouillon').first()).toBeVisible();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `e2e/.results/ctc-1-financier-${theme}.png`, fullPage: true });

    await page.getByRole('button', { name: 'Nouveau contrat' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog').getByLabel(/Montant/)).toBeVisible();
    await page.screenshot({ path: `e2e/.results/ctc-1-financier-creation-${theme}.png` });
  });

  test(`CTC timeline d'étude en thème ${theme}`, async ({ page }) => {
    await seedSession(page, theme);
    await mockApi(page, MOCKS);
    await page.goto(`/ctc/study/${STUDY}/timeline`);
    await expect(page.getByRole('heading', { name: "Timeline de l'étude" })).toBeVisible();
    await expect(page.getByText('EIG déclaré — site 03')).toBeVisible();
    await expect(page.getByText('Demande guichet reçue')).toBeVisible();
    await page.screenshot({ path: `e2e/.results/ctc-1-timeline-${theme}.png`, fullPage: true });
  });
}
