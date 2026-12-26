import { randomUUID } from 'crypto';
import { expect, test } from '@playwright/test';
import { api } from '../support/api';
import { flowStudy } from '../support/flows';
import { requireEnvironment } from '../support/health';
import { loadState, need, saveState, uniq } from '../support/state';
import { choose, dropdown, fillCalendar, fillNumber, frDate, idFromUrl, loginAs, openAs } from '../support/ui';

/**
 * Scénario C4 — Pharmacie (étape 8 de docs/RECETTE-FLUX.md), rôle PHARMACIST :
 * création d'un médicament, réception de stock, dispensation à un patient (le stock diminue).
 */
requireEnvironment();

const PRODUCER = 'tests/07-pharmacie.spec.ts';
const RECEIVED = 100;
const DISPENSED = 10;

/** Quantité totale en stock d'un médicament (somme de ses lots). */
async function stockOf(drugId: string): Promise<number> {
  return (await api().stocks('PHARMACIST')).filter(s => s.drugId === drugId).reduce((sum, s) => sum + s.quantity, 0);
}

test.describe('C4 — Pharmacie', () => {
  test('C4.1 · PHARMACIST crée un médicament (/pharmacy/drugs/new)', async ({ page }, testInfo) => {
    const study = await flowStudy(testInfo, 'ONGOING');
    const name = uniq('Médicament démo');
    await loginAs(page, 'PHARMACIST');

    await test.step('Pharmacie → Médicaments → Nouveau', async () => {
      await openAs(page, 'PHARMACIST', '/pharmacy/drugs/new');
      await expect(page.getByRole('heading', { name: 'Nouveau médicament' })).toBeVisible();
      await page.locator('#drug-study').fill(study.id);
      await page.locator('#drug-name').fill(name);
      await page.locator('#drug-inn').fill('inn-e2e');
      await page.locator('#drug-dosage').fill('100 mg');
      await choose(page, dropdown(page, 0), 'Comprimé');
      await choose(page, dropdown(page, 1), 'Médicament expérimental (IMP)');
      await page.locator('#drug-batch').fill(`LOT-${loadState().runId}`);
      await page.getByRole('button', { name: 'Créer le médicament' }).click();
    });

    await test.step('La fiche du médicament s\'ouvre', async () => {
      await expect(page).toHaveURL(/\/pharmacy\/drugs\/[0-9a-f-]{36}$/);
      await expect(page.getByRole('heading', { name })).toBeVisible();
      saveState({ drug: { id: idFromUrl(page), name, studyId: study.id } });
    });
  });

  test('C4.2 · PHARMACIST réceptionne du stock (/pharmacy/receive)', async ({ page }) => {
    const drug = need(loadState().drug, 'le médicament', `${PRODUCER} (C4.1)`);
    const before = await stockOf(drug.id);
    await loginAs(page, 'PHARMACIST');
    await openAs(page, 'PHARMACIST', '/pharmacy/receive');

    await test.step('Saisie manuelle : médicament, lot, quantité, unité, dates', async () => {
      await dropdown(page, 0).click();
      await page.getByRole('option', { name: new RegExp(drug.name) }).click();
      await page.getByPlaceholder('Ex : LOT-2026-001').fill(`LOT-${loadState().runId}`);
      await fillNumber(page.locator('p-inputNumber:visible').first(), String(RECEIVED));
      await page.getByPlaceholder('Ex : comprimés, mL, flacons').fill('comprimés');
      await fillCalendar(page.locator('p-calendar:visible').nth(0), frDate());
      await fillCalendar(page.locator('p-calendar:visible').nth(1), frDate(365));
      await page.getByPlaceholder('Ex : Armoire A, Réfrigérateur 2').fill('Armoire E2E');
      await page.getByRole('button', { name: 'Enregistrer la réception' }).click();
      await expect(page.getByText('Stock enregistré avec succès.')).toBeVisible();
    });

    await test.step('Pharmacie → Stocks : le stock du médicament a augmenté', async () => {
      expect(await stockOf(drug.id)).toBe(before + RECEIVED);
      await openAs(page, 'PHARMACIST', '/pharmacy/stocks');
      await page.getByPlaceholder('Médicament, lot, emplacement…').fill(drug.name);
      await expect(page.getByRole('row').filter({ hasText: drug.name }).first()).toBeVisible();
    });

    await test.step('Libérer le lot de la quarantaine (Changer le statut : QUARANTINE vers AVAILABLE)', async () => {
      const row = page.getByRole('row').filter({ hasText: `LOT-${loadState().runId}` }).first();
      await row.locator('button:has(.pi-pencil)').click();
      const dialog = page.getByRole('dialog', { name: 'Changer le statut du stock' });
      await expect(dialog).toBeVisible();
      // La valeur initiale (statut courant) est écrite dans la liste après l'ouverture : attendre qu'elle soit posée avant de choisir.
      await expect(dialog.locator('.p-dropdown-label')).toContainText('Quarantaine');
      await choose(page, dialog.locator('p-dropdown'), 'Disponible');
      const patched = page.waitForResponse(r => r.request().method() === 'PATCH' && /\/pharmacy\/stocks\/[^/]+\/status$/.test(r.url()));
      await dialog.getByRole('button', { name: 'Confirmer' }).click();
      const res = await patched;
      expect(res.status(), `PATCH statut du stock : ${await res.text()}`).toBe(200);
      await expect.poll(async () => (await api().stocks('PHARMACIST')).find(s => s.drugId === drug.id)?.status, { timeout: 15_000 }).toBe('AVAILABLE');
    });
  });

  test('C4.3 · PHARMACIST dispense à un patient : le stock diminue', async ({ page }) => {
    const drug = need(loadState().drug, 'le médicament', `${PRODUCER} (C4.1)`);
    const before = await stockOf(drug.id);
    expect(before, `Aucun stock pour ${drug.name} : la réception (C4.2) doit avoir réussi`).toBeGreaterThanOrEqual(DISPENSED);
    const patient = `PAT-${loadState().runId}`;
    const pharmacistId = (await api().session('PHARMACIST')).userId;
    await loginAs(page, 'PHARMACIST');
    await openAs(page, 'PHARMACIST', '/pharmacy/dispensations');

    await test.step('Nouvelle dispensation : patient, étude, médicament, visite, quantité', async () => {
      await page.getByPlaceholder('Ex : PAT-001').fill(patient);
      await page.getByPlaceholder("UUID de l'étude").fill(drug.studyId);
      await dropdown(page, 0).click();
      await page.getByRole('option', { name: new RegExp(drug.name) }).click();
      await page.getByPlaceholder('Ex : V3').fill('V1');
      await fillCalendar(page.locator('p-calendar:visible').first(), frDate());
      await fillNumber(page.locator('p-inputNumber:visible').first(), String(DISPENSED));
      await page.getByPlaceholder('UUID du pharmacien').fill(pharmacistId);
      await page.getByPlaceholder('UUID du prescripteur').fill(randomUUID());
      await page.getByRole('button', { name: 'Enregistrer la dispensation' }).click();
      await expect(page.getByText('Dispensation enregistrée avec succès.')).toBeVisible();
    });

    await test.step('Le stock diminue de la quantité dispensée et la dispensation est consultable', async () => {
      expect(await stockOf(drug.id)).toBe(before - DISPENSED);
      const history = await api().dispensationsByPatient('PHARMACIST', patient);
      expect(history.map(d => d.quantity)).toContain(DISPENSED);
    });
  });
});
