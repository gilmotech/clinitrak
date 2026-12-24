import { test, expect } from '@playwright/test';
import { mockApi, seedSession } from './support';

const DOCUMENTS = [
  {
    id: 'd-1', fileName: 'a1.pdf', originalFileName: 'Protocole_ONCO-2026_v2.pdf', fileSize: 2_411_520,
    mimeType: 'application/pdf', documentType: 'PROTOCOL', module: 'STUDY', description: 'Version amendée',
    version: 2, uploadedBy: 'marie.dupont@example.test', uploadedAt: '2026-11-03T09:15:00Z',
    updatedAt: '2026-11-03T09:15:00Z', tenantId: 'saintluc',
  },
  {
    id: 'd-2', fileName: 'b2.docx', originalFileName: 'Consentement_eclaire_FR.docx', fileSize: 184_320,
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    documentType: 'INFORMED_CONSENT', module: 'ETHICS', version: 1, uploadedBy: 'paul.martin@example.test',
    uploadedAt: '2026-11-10T14:40:00Z', updatedAt: '2026-11-10T14:40:00Z', tenantId: 'saintluc',
  },
  {
    id: 'd-3', fileName: 'c3.png', originalFileName: 'Scan_facture_pharmacie.png', fileSize: 512_000,
    mimeType: 'image/png', documentType: 'CONTRACT', module: 'PHARMACY', version: 1,
    uploadedBy: 'marie.dupont@example.test', uploadedAt: '2026-12-01T08:05:00Z',
    updatedAt: '2026-12-01T08:05:00Z', tenantId: 'saintluc',
  },
];

const PAGE = { content: DOCUMENTS, totalElements: 3, totalPages: 1, number: 0, size: 25, first: true, last: true };

for (const theme of ['light', 'dark'] as const) {
  test.describe(`documents en thème ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await seedSession(page, theme);
      await mockApi(page, { '/documents': PAGE });
      await page.goto('/documents');
      await expect(page.getByRole('heading', { name: 'Documents', level: 1 })).toBeVisible();
      await expect(page.getByText('Protocole_ONCO-2026_v2.pdf')).toBeVisible();
    });

    test('liste des documents', async ({ page }) => {
      await expect(page.getByRole('table')).toBeVisible();
      await expect(page.getByText('Scan_facture_pharmacie.png')).toBeVisible();
      await expect(page.getByText('3 document(s)')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/documents-liste-${theme}.png` });
    });

    test('dialogue de dépôt', async ({ page }) => {
      await page.getByRole('button', { name: 'Déposer un document' }).click();
      const dialog = page.getByRole('dialog', { name: 'Déposer un document' });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('Glisser-déposer un fichier ici')).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Déposer', exact: true })).toBeDisabled();
      await page.screenshot({ path: `e2e/.results/documents-depot-${theme}.png` });
    });

    test('confirmation de suppression', async ({ page }) => {
      await page.getByRole('button', { name: 'Supprimer' }).first().click();
      const dialog = page.getByRole('dialog', { name: 'Confirmation de suppression' });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('Protocole_ONCO-2026_v2.pdf')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/documents-suppression-${theme}.png` });
      await dialog.getByRole('button', { name: 'Annuler' }).click();
      await expect(dialog).toBeHidden();
    });
  });
}
