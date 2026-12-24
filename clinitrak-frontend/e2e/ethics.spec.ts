import { test, expect } from '@playwright/test';
import { EMPTY_PAGE, mockApi, seedSession } from './support';

/** Date ISO (yyyy-MM-dd) à `days` jours d'aujourd'hui. */
const day = (days: number) => {
  const d = new Date(); d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const page1 = (content: unknown[]) => ({ ...EMPTY_PAGE, content, totalElements: content.length, totalPages: 1 });

/** Avis CE au format EthicsReviewResponse. */
const review = (n: number, decision: string, decisionLabel: string, type = 'INITIAL', typeLabel = 'Initial') => ({
  id: `r-${n}`, tenantId: 'saintluc', studyId: `3f2a9c1${n}-1111-4222-8333-444455556666`,
  ethicsNumber: `CE-2026-00${n}`, reviewType: type, reviewTypeLabel: typeLabel, submissionDate: day(-20 + n),
  decision, decisionLabel, rapporteurName: n % 2 ? 'Pr. Claire Martin' : undefined, reminderSent: false,
  createdAt: day(-20 + n), updatedAt: day(-20 + n),
});
const REVIEWS = [
  review(1, 'PENDING', 'En attente'), review(2, 'APPROVED', 'Approuvé', 'AMENDMENT', 'Amendement'),
  review(3, 'REJECTED', 'Refusé'), review(4, 'MORE_INFO_REQUESTED', 'Informations complémentaires', 'SAE', 'Événement indésirable grave (SAE)'),
  review(5, 'WITHDRAWN', 'Retiré'),
];

/** Réunions au format MeetingResponse. */
const meeting = (id: string, offset: number, status: string, statusLabel: string, type = 'ORDINARY', typeLabel = 'Ordinaire') => ({
  id, tenantId: 'saintluc', meetingDate: day(offset), meetingTime: '14:00', meetingType: type, meetingTypeLabel: typeLabel,
  location: 'Salle B12', status, statusLabel, notes: 'Séance mensuelle du comité.', agendaItemCount: 3, createdAt: day(-30),
});
const MEETINGS = [
  meeting('m-1', 3, 'PLANNED', 'Planifiée'), meeting('m-2', -4, 'COMPLETED', 'Terminée'),
  meeting('m-3', 8, 'IN_PROGRESS', 'En cours', 'EXTRAORDINARY', 'Extraordinaire'), meeting('m-4', 12, 'CANCELLED', 'Annulée'),
];

const AGENDA = [
  { id: 'a-1', studyId: '3f2a9c11-1111-4222-8333-444455556666', itemOrder: 1, itemType: 'Présentation initiale', durationMinutes: 20, decision: 'APPROVED', decisionLabel: 'Approuvé', comments: 'Avis favorable avec réserves mineures.' },
  { id: 'a-2', itemOrder: 2, itemType: 'Amendement', durationMinutes: 15 },
  { id: 'a-3', studyId: '3f2a9c13-1111-4222-8333-444455556666', itemOrder: 3, durationMinutes: 10, decision: 'MORE_INFO_REQUESTED', decisionLabel: 'Informations complémentaires' },
];

const DASHBOARD = {
  pendingReviews: 7, reviewsLastMonth: 12, upcomingMeetings: 2, annualReportsDue: 4, annualReportsOverdue: 2,
  nextMeeting: MEETINGS[0], reviewsByDecision: { PENDING: 7, APPROVED: 20 }, recentPendingReviews: [REVIEWS[0], review(6, 'PENDING', 'En attente', 'ANNUAL_REPORT', 'Rapport annuel')],
};

/** Rapports annuels au format AnnualReportResponse. */
const report = (n: number, status: string, statusLabel: string, due: number) => ({
  id: `ar-${n}`, tenantId: 'saintluc', studyId: `7b1d4e2${n}-1111-4222-8333-444455556666`, reportYear: 2026, dueDate: day(due),
  receivedDate: status === 'RECEIVED' ? day(-2) : undefined, status, statusLabel, reminderSent60: true, reminderSent30: n < 3,
  reminderSent0: false, notes: undefined, daysUntilDue: due,
});
const REPORTS = [report(1, 'OVERDUE', 'En retard', -10), report(2, 'PENDING', 'En attente', 15), report(3, 'RECEIVED', 'Reçu', 40), report(4, 'REVIEWED', 'Examiné', 90)];

const TEMPLATES = [
  { id: 't-1', templateCode: 'APPROVAL', templateName: 'Lettre d’approbation', templateType: 'APPROVAL_LETTER', language: 'fr', isActive: true, subject: 'Avis favorable du comité d’éthique' },
  { id: 't-2', templateCode: 'REMINDER', templateName: 'Rappel rapport annuel', templateType: 'REMINDER', language: 'fr', isActive: true, subject: 'Rappel : rapport annuel à transmettre' },
];
const CORRESPONDENCES = [
  { id: 'c-1', studyId: 's-1', subject: 'Avis favorable du comité d’éthique', recipientEmail: 'jean.dupont@example.test', recipientName: 'Pr. Jean Dupont', generatedDate: day(-3), sent: true, createdAt: day(-3) },
  { id: 'c-2', studyId: 's-1', subject: 'Rappel : rapport annuel à transmettre', recipientEmail: 'jean.dupont@example.test', recipientName: 'Pr. Jean Dupont', generatedDate: day(-1), sent: false, createdAt: day(-1) },
];

/** Clés spécifiques d'abord : mockApi prend le premier motif qui correspond. */
const MOCKS = {
  '/ethics/dashboard': DASHBOARD,
  '/ethics/reviews/r-1': REVIEWS[0],
  '/ethics/reviews': page1(REVIEWS),
  '/ethics/meetings/m-1/agenda': AGENDA,
  '/ethics/meetings': MEETINGS,
  '/ethics/annual-reports': page1(REPORTS),
  '/ethics/correspondence/templates': TEMPLATES,
  '/ethics/correspondence/by-study': page1(CORRESPONDENCES),
};

for (const theme of ['light', 'dark'] as const) {
  test.describe(`comité d'éthique en thème ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await seedSession(page, theme);
      await mockApi(page, MOCKS);
    });

    test('tableau de bord', async ({ page }) => {
      await page.goto('/ethics');
      await expect(page.getByRole('heading', { name: 'Comité d\'Éthique' })).toBeVisible();
      await expect(page.getByText('Avis en attente', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Prochaine réunion' })).toBeVisible();
      await expect(page.getByText('CE-2026-001')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/ethics-dashboard-${theme}.png`, fullPage: true });
    });

    test('liste des avis et dialogue de décision', async ({ page }) => {
      await page.goto('/ethics/reviews');
      await expect(page.getByRole('heading', { name: 'Avis Comité d\'Éthique' })).toBeVisible();
      await expect(page.getByText('CE-2026-003')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/ethics-reviews-${theme}.png`, fullPage: true });
      await page.getByRole('button', { name: 'Décision' }).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.getByText('Date de décision')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/ethics-reviews-dialog-${theme}.png` });
    });

    test('calendrier des réunions', async ({ page }) => {
      await page.goto('/ethics/meetings');
      await expect(page.getByRole('heading', { name: 'Calendrier des réunions CE' })).toBeVisible();
      await expect(page.getByText('Ordinaire — Salle B12').first()).toBeVisible();
      await page.screenshot({ path: `e2e/.results/ethics-meetings-${theme}.png`, fullPage: true });
      await page.getByRole('button', { name: 'Nouvelle réunion' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/ethics-meetings-dialog-${theme}.png` });
    });

    test('détail d\'une réunion', async ({ page }) => {
      await page.goto('/ethics/meetings/m-1');
      await expect(page.getByRole('heading', { name: 'Détail de la réunion' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Ordre du jour' })).toBeVisible();
      await expect(page.getByText('Présentation initiale')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/ethics-meeting-detail-${theme}.png`, fullPage: true });
    });

    test('rapports annuels', async ({ page }) => {
      await page.goto('/ethics/annual-reports');
      await expect(page.getByRole('heading', { name: 'Rapports annuels' })).toBeVisible();
      await expect(page.getByText('1 rapport(s) en retard')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Marquer reçu' }).first()).toBeVisible();
      await page.screenshot({ path: `e2e/.results/ethics-annual-reports-${theme}.png`, fullPage: true });
    });

    test('correspondances', async ({ page }) => {
      await page.goto('/ethics/correspondence');
      await expect(page.getByRole('heading', { name: 'Correspondances', exact: true })).toBeVisible();
      await page.getByLabel('ID Étude pour filtrer').fill('s-1');
      await page.getByRole('button', { name: 'Rechercher' }).click();
      await expect(page.getByText('Pr. Jean Dupont').first()).toBeVisible();
      await page.screenshot({ path: `e2e/.results/ethics-correspondence-${theme}.png`, fullPage: true });
    });

    test('formulaire d\'avis : création en deux étapes', async ({ page }) => {
      await page.goto('/ethics/reviews/new');
      await expect(page.getByRole('heading', { name: 'Nouvel avis CE' })).toBeVisible();
      await expect(page.getByLabel(/Identifiant de l'étude/)).toBeVisible();
      await page.screenshot({ path: `e2e/.results/ethics-review-form-${theme}.png`, fullPage: true });
      await page.getByLabel(/Identifiant de l'étude/).fill('3f2a9c11-1111-4222-8333-444455556666');
      await page.locator('gds-select').filter({ hasText: "Type d'avis" }).getByRole('combobox').click();
      await page.getByRole('option', { name: 'Initial' }).click();
      await page.getByRole('button', { name: 'Suivant' }).click();
      await expect(page.getByText('Récapitulatif')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/ethics-review-form-step2-${theme}.png`, fullPage: true });
    });

    test('formulaire d\'avis : mode décision', async ({ page }) => {
      await page.goto('/ethics/reviews/r-1/decision');
      await expect(page.getByRole('heading', { name: /Décision CE — CE-2026-001/ })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Enregistrement de la décision' })).toBeVisible();
      await page.screenshot({ path: `e2e/.results/ethics-review-decision-${theme}.png`, fullPage: true });
    });
  });
}
