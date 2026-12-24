import { test, expect } from '@playwright/test';
import { mockApi, seedSession } from './support';

const SUMMARIES = [
  {
    id: 's-1', studyNumber: 'CT-2026-001', title: 'Essai de phase III du nouvel inhibiteur de checkpoint dans le cancer du poumon',
    acronym: 'ONCO-LUNG', studyType: 'INTERVENTIONAL', currentStatus: 'ONGOING', currentStatusLabel: 'En cours',
    sponsorType: 'ACADEMIC', sponsor: 'Cliniques universitaires Saint-Luc', principalInvestigator: 'Pr Claire Lambert',
    phase: 'PHASE_3', phaseLabel: 'Phase III', startDate: '2026-02-01', endDate: '2028-02-01',
    targetEnrollment: 120, currentEnrollment: 48, isSponsorCusl: true,
  },
  {
    id: 's-2', studyNumber: 'CT-2026-002', title: 'Registre observationnel de l’insuffisance cardiaque',
    acronym: null, studyType: 'OBSERVATIONAL', currentStatus: 'DRAFT', currentStatusLabel: 'Brouillon',
    sponsorType: 'COMMERCIAL', sponsor: 'CardioPharma', principalInvestigator: 'Dr Paul Martin',
    phase: 'NA', phaseLabel: 'N/A', startDate: null, endDate: null,
    targetEnrollment: null, currentEnrollment: 0, isSponsorCusl: false,
  },
  {
    id: 's-3', studyNumber: 'CT-2025-014', title: 'Accès élargi à une thérapie génique pédiatrique',
    acronym: 'GENE-PED', studyType: 'EXPANDED_ACCESS', currentStatus: 'SUSPENDED', currentStatusLabel: 'Suspendu',
    sponsorType: 'INSTITUTIONAL', sponsor: 'Hôpital Erasme', principalInvestigator: 'Dr Sophie Dubois',
    phase: 'PHASE_2', phaseLabel: 'Phase II', startDate: '2025-09-15', endDate: null,
    targetEnrollment: 20, currentEnrollment: 7, isSponsorCusl: false,
  },
];
const LIST = { content: SUMMARIES, page: 0, size: 20, totalElements: 3, totalPages: 1, last: true };

const STUDY = {
  id: 's-1', tenantId: 'saintluc', studyNumber: 'CT-2026-001', ethicsNumber: 'B403202612345', eudractNumber: '2026-001234-56',
  ctisNumber: '2026-501234-12-00', title: SUMMARIES[0].title, acronym: 'ONCO-LUNG',
  studyType: 'INTERVENTIONAL', studyTypeLabel: 'Interventionnelle', sponsorType: 'ACADEMIC', sponsorTypeLabel: 'Académique',
  sponsor: 'Cliniques universitaires Saint-Luc', principalInvestigator: 'Pr Claire Lambert', therapeuticArea: 'Oncologie',
  phase: 'PHASE_3', phaseLabel: 'Phase III', currentStatus: 'ONGOING', currentStatusLabel: 'En cours',
  startDate: '2026-02-01', endDate: '2028-02-01', approvalDate: '2026-01-10', targetEnrollment: 120, currentEnrollment: 48,
  isSponsorCusl: true, description: 'Étude randomisée en double aveugle comparant le traitement expérimental au standard de soins.',
  createdAt: '2025-12-01T10:00:00Z', updatedAt: '2026-11-01T10:00:00Z', createdBy: 'marie.dupont@example.test',
};
const CONTACTS = [
  { id: 'c-1', contactType: 'INVESTIGATOR', contactTypeLabel: 'Investigateur', firstName: 'Claire', lastName: 'Lambert',
    email: 'claire.lambert@example.test', phone: '+32 2 764 11 11', organization: 'Saint-Luc', isPrimary: true, active: true },
  { id: 'c-2', contactType: 'CRA', contactTypeLabel: 'CRA', firstName: 'Julien', lastName: 'Moreau',
    email: null, phone: null, organization: 'CRO Partners', isPrimary: false, active: true },
];
const SUBMISSIONS = { content: [
  { id: 'su-1', submissionType: 'INITIAL', submissionDate: '2025-12-15', dueDate: '2026-01-15', status: 'APPROVED',
    submittedBy: 'Marie Dupont', receivedDate: '2026-01-10', referenceNumber: 'REF-001', comments: null, createdAt: '2025-12-15T09:00:00Z' },
  { id: 'su-2', submissionType: 'AMENDMENT', submissionDate: '2026-06-01', dueDate: null, status: 'PENDING',
    submittedBy: null, receivedDate: null, referenceNumber: null, comments: null, createdAt: '2026-06-01T09:00:00Z' },
], page: 0, size: 20, totalElements: 2, totalPages: 1, last: true };
const PATIENTS = { content: [
  { id: 'p-1', patientCode: 'P001', inclusionDate: '2026-03-01', exclusionDate: null, status: 'ONGOING', siteCode: 'BXL-01', notes: null, createdAt: '2026-03-01T09:00:00Z' },
  { id: 'p-2', patientCode: 'P002', inclusionDate: null, exclusionDate: null, status: 'SCREENED', siteCode: null, notes: null, createdAt: '2026-03-05T09:00:00Z' },
], page: 0, size: 20, totalElements: 2, totalPages: 1, last: true };
const HISTORY = [
  { id: 'h-1', status: 'DRAFT', statusDate: '2025-12-01', comment: null, changedBy: 'marie.dupont@example.test' },
  { id: 'h-2', status: 'APPROVED', statusDate: '2026-01-10', comment: 'Avis favorable du comité d’éthique.', changedBy: 'paul.martin@example.test' },
  { id: 'h-3', status: 'ONGOING', statusDate: '2026-02-01', comment: null, changedBy: 'marie.dupont@example.test' },
];

// Les motifs les plus précis d'abord : le premier qui correspond à l'URL gagne.
const MOCKS = {
  '/s-1/contacts': CONTACTS,
  '/s-1/submissions': SUBMISSIONS,
  '/s-1/patients': PATIENTS,
  '/s-1/statuses': HISTORY,
  '/v1/studies/s-1': STUDY,
  '/v1/studies?': LIST,
};

for (const theme of ['light', 'dark'] as const) {
  test.describe(`études en thème ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await seedSession(page, theme);
      await mockApi(page, MOCKS);
    });

    test('liste des études', async ({ page }) => {
      await page.goto('/studies');
      await expect(page.getByRole('heading', { name: 'Études cliniques', level: 1 })).toBeVisible();
      await expect(page.getByText('3 étude(s) trouvée(s)')).toBeVisible();
      await expect(page.getByRole('table')).toBeVisible();
      await expect(page.getByRole('link', { name: 'CT-2026-001' })).toBeVisible();
      await expect(page.getByText('Registre observationnel de l’insuffisance cardiaque')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/studies-liste-${theme}.png`, fullPage: true });
    });

    test('formulaire de création', async ({ page }) => {
      await page.goto('/studies/new');
      await expect(page.getByRole('heading', { name: 'Nouvelle étude clinique', level: 1 })).toBeVisible();
      await expect(page.getByLabel('Titre complet')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Suivant' })).toBeDisabled();
      await page.getByLabel('Titre complet').fill('Étude de démonstration');
      await page.screenshot({ path: `e2e/.results/studies-formulaire-${theme}.png`, fullPage: true });
      await page.locator('gds-select', { hasText: /Type d.étude/ }).getByRole('combobox').click();
      await page.getByRole('option', { name: 'Interventionnelle' }).click();
      await page.locator('gds-select', { hasText: /Type de sponsor/ }).getByRole('combobox').click();
      await page.getByRole('option', { name: 'Académique' }).click();
      await page.getByRole('button', { name: 'Suivant' }).click();
      await expect(page.getByRole('heading', { name: 'Dates et inclusions' })).toBeVisible();
      await page.screenshot({ path: `e2e/.results/studies-formulaire-etape2-${theme}.png`, fullPage: true });
      await page.getByRole('button', { name: 'Suivant' }).click();
      await expect(page.getByText('Étude de démonstration')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/studies-formulaire-etape3-${theme}.png`, fullPage: true });
    });

    test('détail d’une étude', async ({ page }) => {
      await page.goto('/studies/s-1');
      await expect(page.getByRole('heading', { name: 'ONCO-LUNG', level: 1 })).toBeVisible();
      await expect(page.getByText('B403202612345')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/studies-detail-${theme}.png`, fullPage: true });
      await page.getByRole('tab', { name: /Contacts/ }).click();
      await expect(page.getByText('claire.lambert@example.test')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/studies-detail-contacts-${theme}.png`, fullPage: true });
      await page.getByRole('tab', { name: /Soumissions/ }).click();
      await expect(page.getByText('REF-001')).toBeVisible();
      await page.getByRole('tab', { name: /Patients/ }).click();
      await expect(page.getByText('P001')).toBeVisible();
      await page.getByRole('tab', { name: 'Historique' }).click();
      await expect(page.getByText('Avis favorable du comité d’éthique.')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/studies-detail-historique-${theme}.png`, fullPage: true });
      await page.getByRole('tab', { name: 'Général' }).click();
      await page.getByRole('button', { name: 'Modifier le statut' }).click();
      const dialog = page.getByRole('dialog', { name: /Modifier le statut/ });
      await expect(dialog).toBeVisible();
      await page.screenshot({ path: `e2e/.results/studies-detail-statut-${theme}.png` });
    });
  });
}
