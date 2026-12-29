import { test, expect } from '@playwright/test';
import { mockApi, seedSession } from './support';

const REQUESTS = [
  {
    id: 'req-aaaa-1111', externalUserId: 'x-1', externalUserName: 'Jean Martin',
    targetModule: 'CE', targetModuleLabel: "Comité d'Éthique (CE)",
    requestType: 'NEW_STUDY', requestTypeLabel: 'Nouvelle étude',
    title: 'Étude de phase II sur un traitement oncologique', description: 'Résumé',
    submissionDate: '2026-11-03T09:00:00', status: 'UNDER_REVIEW', statusLabel: 'En cours d\'examen',
    documents: [{ id: 'd1', fileName: 'protocole.pdf', fileSize: 1200, mimeType: 'application/pdf', uploadedAt: '2026-11-03T09:00:00' }],
    createdAt: '2026-11-01T08:00:00',
  },
  {
    id: 'req-bbbb-2222', externalUserId: 'x-1', externalUserName: 'Jean Martin',
    targetModule: 'CTC', targetModuleLabel: 'Centre de Thérapie Cellulaire (CTC)',
    requestType: 'AMENDMENT', requestTypeLabel: 'Amendement',
    title: 'Amendement n°2 — critères d\'inclusion', submissionDate: '2026-10-12T09:00:00',
    status: 'ACCEPTED', statusLabel: 'Acceptée', documents: [], createdAt: '2026-10-10T08:00:00',
  },
  {
    id: 'req-cccc-3333', externalUserId: 'x-1', externalUserName: 'Jean Martin',
    targetModule: 'CE', targetModuleLabel: "Comité d'Éthique (CE)",
    requestType: 'INFORMATION', requestTypeLabel: "Demande d'information",
    title: 'Question sur le calendrier des réunions', status: 'MORE_INFO', statusLabel: 'Informations demandées',
    documents: [], createdAt: '2026-09-20T08:00:00',
  },
];

const DESTINATIONS = [
  { code: 'CTC', label: 'Centre de Thérapie Cellulaire (CTC)', description: null },
  { code: 'ETHICS_COMMITTEE', label: "Comité d'Éthique (CE)", description: null },
];

const MESSAGES = [
  { id: 'm1', requestId: 'req-aaaa-1111', senderId: 'i1', senderType: 'INTERNAL', senderTypeLabel: 'Interne',
    content: 'Bonjour, pouvez-vous préciser la durée de suivi ?', sentAt: '2026-11-04T10:15:00' },
  { id: 'm2', requestId: 'req-aaaa-1111', senderId: 'x-1', senderType: 'EXTERNAL', senderTypeLabel: 'Externe',
    content: 'Le suivi est de 24 mois.', sentAt: '2026-11-04T11:02:00' },
];

for (const theme of ['light', 'dark'] as const) {
  test(`exchange : suivi des demandes en thème ${theme}`, async ({ page }) => {
    await seedSession(page, theme);
    await mockApi(page, { '/exchange/requests': REQUESTS });
    await page.goto('/exchange/tracking/req-aaaa-1111');
    await expect(page.getByRole('heading', { name: 'Mes demandes' })).toBeVisible();
    await expect(page.getByText('Amendement n°2')).toBeVisible();
    await expect(page.getByText('Historique')).toBeVisible();
    await page.screenshot({ path: `e2e/.results/exchange-tracking-${theme}.png`, fullPage: true });
  });

  test(`exchange : messagerie en thème ${theme}`, async ({ page }) => {
    await seedSession(page, theme);
    await mockApi(page, { '/messages': MESSAGES });
    await page.goto('/exchange/messages/req-aaaa-1111');
    await expect(page.getByRole('heading', { name: /Messagerie/ })).toBeVisible();
    await expect(page.getByText('Le suivi est de 24 mois.')).toBeVisible();
    await page.screenshot({ path: `e2e/.results/exchange-messaging-${theme}.png`, fullPage: true });
  });

  test(`exchange : assistant de demande en thème ${theme}`, async ({ page }) => {
    await seedSession(page, theme);
    await mockApi(page, { '/destinations': DESTINATIONS, '/custom-field-definitions': [] });
    await page.goto('/exchange/submit');
    await expect(page.getByRole('heading', { name: 'Nouvelle demande' })).toBeVisible();
    await page.getByRole('radio', { name: /Comité d'Éthique/ }).click();
    await page.getByRole('radio', { name: /Amendement/ }).click();
    await page.screenshot({ path: `e2e/.results/exchange-wizard-1-${theme}.png`, fullPage: true });
    await page.getByRole('button', { name: /Suivant/ }).click();
    await expect(page.getByRole('heading', { name: /Étape 2/ })).toBeVisible();
    await page.getByLabel(/Titre de l'étude/).fill('Titre test');
    await page.screenshot({ path: `e2e/.results/exchange-wizard-2-${theme}.png`, fullPage: true });
    await page.getByRole('button', { name: /Suivant/ }).click();
    await page.getByLabel(/Investigateur principal/).fill('Dr Test');
    await page.getByLabel(/Institution/).fill('Saint-Luc');
    await page.getByRole('button', { name: /Suivant/ }).click();
    await expect(page.getByRole('heading', { name: /Étape 4/ })).toBeVisible();
    await expect(page.getByTestId('documents-not-sent')).toContainText('ne seront pas joints');
    await page.getByRole('button', { name: /Suivant/ }).click();
    await expect(page.getByRole('heading', { name: /Étape 5/ })).toBeVisible();
    await page.screenshot({ path: `e2e/.results/exchange-wizard-5-${theme}.png`, fullPage: true });
    await page.getByRole('button', { name: /Suivant/ }).click();
    await expect(page.getByRole('heading', { name: /Étape 6/ })).toBeVisible();
    await page.screenshot({ path: `e2e/.results/exchange-wizard-6-${theme}.png`, fullPage: true });
  });
}
