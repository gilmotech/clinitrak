import { test, expect } from '@playwright/test';
import { mockApi, seedSession } from './support';

const SID = '5d0f6a52-1c3e-4b8a-9a77-0c1d2e3f4a5b';

const visits = [
  { id: 'v1', studyId: SID, visitDate: '2026-11-05', visitType: 'ROUTINE', visitTypeLabel: 'Routine', monitorName: 'Julie Martin',
    findings: 'Deux écarts mineurs au consentement', correctionDeadline: '2026-11-30', status: 'COMPLETED', statusLabel: 'Effectuée', createdAt: '2026-10-01T10:00:00' },
  { id: 'v2', studyId: SID, visitDate: '2027-02-12', visitType: 'CLOSE_OUT', visitTypeLabel: 'Clôture', monitorName: 'Paul Dubois',
    status: 'PLANNED', statusLabel: 'Planifiée', createdAt: '2026-10-02T10:00:00' },
];
const events = [
  { id: 'e1', studyId: SID, eventType: 'SAE', eventTypeLabel: 'EIG', eventDate: '2026-11-20', severity: 'CRITICAL', severityLabel: 'Critique',
    description: 'Hospitalisation d\'un participant', status: 'OPEN', statusLabel: 'Ouvert', createdAt: '2026-11-20T10:00:00' },
  { id: 'e2', studyId: SID, eventType: 'CAPA', eventTypeLabel: 'CAPA', eventDate: '2026-10-10', severity: 'MEDIUM', severityLabel: 'Moyenne',
    description: 'Formation du personnel', status: 'IN_PROGRESS', statusLabel: 'En cours', createdAt: '2026-10-10T10:00:00' },
  { id: 'e3', studyId: SID, eventType: 'DEVIATION', eventTypeLabel: 'Déviation', eventDate: '2026-09-01', severity: 'LOW', severityLabel: 'Basse',
    description: 'Visite hors fenêtre', status: 'CLOSED', statusLabel: 'Clôturé', closureDate: '2026-09-15', createdAt: '2026-09-01T10:00:00' },
];
const sponsor = [
  { id: 's1', studyId: SID, projectManagerId: 'Claire Lambert', craIds: ['a', 'b'], budgetTotal: 250000, budgetSpent: 190000,
    regulatoryStatus: 'ONGOING', regulatoryStatusLabel: 'En cours', createdAt: '2026-01-01T10:00:00' },
  { id: 's2', studyId: '9a1b2c3d-0000-4000-8000-000000000002', craIds: [], budgetTotal: 100000, budgetSpent: 20000,
    regulatoryStatus: 'SUBMITTED', regulatoryStatusLabel: 'Soumise', createdAt: '2026-02-01T10:00:00' },
];
const stats = [
  { id: 'r1', studyId: SID, requestDate: '2026-12-01', requestorName: 'Dr. Anne Leroy', deadline: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10),
    analysisType: 'SURVIVAL', analysisTypeLabel: 'Survie', dataFormat: 'SAS', dataFormatLabel: 'SAS (.sas7bdat)', status: 'IN_PROGRESS', statusLabel: 'En cours', createdAt: '2026-12-01T10:00:00' },
  { id: 'r2', studyId: SID, requestDate: '2026-10-01', requestorName: 'Dr. Marc Petit', deadline: '2026-11-01',
    analysisType: 'DESCRIPTIVE', analysisTypeLabel: 'Descriptive', dataFormat: 'CSV', dataFormatLabel: 'CSV', status: 'DELIVERED', statusLabel: 'Livrée', deliveredDate: '2026-10-28', createdAt: '2026-10-01T10:00:00' },
];
const contracts = [
  { id: 'c1', studyId: SID, contractType: 'CONVENTION', contractTypeLabel: 'Convention', contractDate: '2026-03-01', amount: 125000.5, currency: 'EUR', currencyLabel: 'EUR',
    status: 'ACTIVE', statusLabel: 'Actif', createdAt: '2026-03-01T10:00:00' },
];
const timeline = { studyId: SID, events: [
  { studyId: SID, eventType: 'SAE', title: 'EIG déclaré', description: 'Hospitalisation', eventDate: '2026-11-20', severity: 'CRITICAL' },
  { studyId: SID, eventType: 'VISIT', title: 'Visite de routine', eventDate: '2026-11-05' },
  { studyId: SID, eventType: 'CONTRACT', title: 'Convention signée', eventDate: '2026-03-01' },
] };

const mocks = {
  '/timeline': timeline,
  'monitoring-visits': visits,
  'quality-events': events,
  'sponsor-studies': sponsor,
  'statistics-requests': stats,
  'financial-contracts': contracts,
};

const screens: { name: string; url: string; heading: string; extra?: string }[] = [
  { name: 'monitoring', url: '/ctc/monitoring', heading: 'Plan de monitoring', extra: 'Julie Martin' },
  { name: 'quality', url: '/ctc/quality', heading: 'Suivi qualité', extra: 'Formation du personnel' },
  { name: 'sponsor', url: '/ctc/sponsor-studies', heading: 'Études promoteur', extra: 'Claire Lambert' },
  { name: 'statistics', url: '/ctc/statistics', heading: 'Demandes statistiques', extra: 'Dr. Anne Leroy' },
  { name: 'detail', url: `/ctc/study/${SID}`, heading: "Détail de l'étude", extra: 'Visite de routine' },
];

for (const theme of ['light', 'dark'] as const) {
  for (const s of screens) {
    test(`ctc ${s.name} en thème ${theme}`, async ({ page }) => {
      await seedSession(page, theme);
      await mockApi(page, mocks);
      await page.goto(s.url);
      await expect(page.getByRole('heading', { name: s.heading }).first()).toBeVisible();
      if (s.extra) await expect(page.getByText(s.extra).first()).toBeVisible();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `e2e/.results/ctc2-${s.name}-${theme}.png` });
    });
  }

  test(`ctc modales de création en thème ${theme}`, async ({ page }) => {
    await seedSession(page, theme);
    await mockApi(page, mocks);
    for (const [url, btn, title, shot] of [
      ['/ctc/monitoring', 'Planifier une visite', 'Planifier une visite de monitoring', 'monitoring-modal'],
      ['/ctc/quality', 'Nouvel événement', 'Nouvel événement qualité', 'quality-modal'],
      ['/ctc/statistics', 'Nouvelle demande', 'Nouvelle demande statistique', 'statistics-modal'],
    ]) {
      await page.goto(url);
      await page.getByRole('button', { name: btn }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.getByRole('dialog').getByText(title).first()).toBeVisible();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `e2e/.results/ctc2-${shot}-${theme}.png` });
    }
  });
}
