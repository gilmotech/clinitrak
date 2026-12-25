import { expect, test } from '@playwright/test';
import { api, isoDate } from '../support/api';
import { flowStudy } from '../support/flows';
import { requireEnvironment } from '../support/health';
import { loadState, need, saveState, uniq } from '../support/state';
import { choose, dropdown, fillCalendar, fillNumber, frDate, idFromUrl, loginAs, openAs } from '../support/ui';

/**
 * Scénario C2 — Dossier promoteur et contrat financier (étape 6 de docs/RECETTE-FLUX.md), rôle CTC_MANAGER :
 * dossier CTC, contrat, plan d'échéances, activation. Le frontend n'a pas de bouton d'activation : elle passe par l'API.
 */
requireEnvironment();

const PRODUCER = 'tests/05-contrat-financier.spec.ts';
const AMOUNT = 10000;

test.describe('C2 — Dossier promoteur et contrat financier', () => {
  test('C2.1 · CTC_MANAGER crée le dossier CTC de l\'étude (/ctc/sponsor-studies/new)', async ({ page }, testInfo) => {
    const study = await flowStudy(testInfo, 'ONGOING');
    await loginAs(page, 'CTC_MANAGER');

    await test.step('CTC → Études promoteur → Nouvelle : étude et budget', async () => {
      await openAs(page, 'CTC_MANAGER', '/ctc/sponsor-studies/new');
      await expect(page.getByRole('heading', { name: 'Nouvelle étude promoteur' })).toBeVisible();
      await page.locator('#ss-study').fill(study.id);
      await page.locator('#ss-budget').fill('25000');
      await page.getByRole('button', { name: 'Créer' }).click();
    });

    await test.step('Le dossier est créé et sa fiche s\'ouvre', async () => {
      await expect(page).toHaveURL(/\/ctc\/sponsor-studies\/[0-9a-f-]{36}$/);
      await expect(page.getByRole('heading', { name: /Dossier CTC de l.étude/ })).toBeVisible();
      expect(idFromUrl(page)).toBeTruthy();
    });
  });

  test('C2.2 · CTC_MANAGER crée le contrat financier (/ctc/financials)', async ({ page }, testInfo) => {
    const study = await flowStudy(testInfo, 'ONGOING');
    await loginAs(page, 'CTC_MANAGER');
    await openAs(page, 'CTC_MANAGER', '/ctc/financials');
    await expect(page.getByRole('heading', { name: 'Contrats financiers' })).toBeVisible();

    await test.step('Nouveau contrat : étude, type, date, montant (total HT à étaler)', async () => {
      await page.getByRole('button', { name: 'Nouveau contrat' }).click();
      const dialog = page.getByRole('dialog', { name: 'Nouveau contrat financier' });
      await expect(dialog).toBeVisible();
      await dialog.getByPlaceholder("UUID de l'étude").fill(study.id);
      await choose(page, dropdown(dialog, 0), 'Convention');
      await fillCalendar(dialog.locator('p-calendar'), frDate());
      await fillNumber(dialog.locator('p-inputNumber'), String(AMOUNT));
      await dialog.getByPlaceholder('Ex : 30 jours fin de mois').fill('30 jours fin de mois');
      await dialog.getByRole('button', { name: 'Créer le contrat' }).click();
      await expect(dialog).toBeHidden();
    });

    await test.step('Le contrat apparaît en « Brouillon » dans le tableau', async () => {
      const row = page.getByRole('row').filter({ hasText: study.id.slice(0, 8) }).first();
      await expect(row).toBeVisible();
      await expect(row).toContainText('Brouillon');
      const contract = (await api().contracts('CTC_MANAGER')).find(c => c.studyId === study.id);
      expect(contract, `Contrat de l'étude ${study.id} introuvable côté API`).toBeTruthy();
      expect(contract!.status).toBe('DRAFT');
      saveState({ contract: { id: contract!.id, studyId: study.id, customer: '', amount: AMOUNT } });
    });
  });

  test('C2.3 · CTC_MANAGER saisit le plan d\'échéances (dialogue « Plan »)', async ({ page }) => {
    const contract = need(loadState().contract, 'le contrat en brouillon', `${PRODUCER} (C2.2)`);
    const customer = uniq('Sponsor facturé');
    await loginAs(page, 'CTC_MANAGER');
    await openAs(page, 'CTC_MANAGER', '/ctc/financials');

    const row = page.getByRole('row').filter({ hasText: contract.studyId.slice(0, 8) }).first();
    await row.getByRole('button', { name: 'Plan' }).click();
    const dialog = page.getByRole('dialog', { name: 'Plan de facturation' });
    await expect(dialog).toBeVisible();

    await test.step('Client, TVA et deux échéances dont la somme égale le montant du contrat', async () => {
      await dialog.locator('label', { hasText: 'Client à facturer' }).locator('xpath=following-sibling::input').fill(customer);
      await dialog.locator('label', { hasText: 'TVA (%)' }).locator('xpath=following-sibling::input').fill('21');
      await dialog.getByPlaceholder('Libellé').first().fill('Acompte E2E');
      await dialog.locator('input[type="date"]').first().fill(isoDate(-1));
      await dialog.locator('input[type="number"][step="0.01"]').first().fill('6000');
      await dialog.getByRole('button', { name: 'Ajouter une échéance' }).click();
      await dialog.getByPlaceholder('Libellé').nth(1).fill('Solde E2E');
      await dialog.locator('input[type="date"]').nth(1).fill(isoDate(30));
      await dialog.locator('input[type="number"][step="0.01"]').nth(1).fill('4000');
      await expect(dialog.getByText('Somme conforme')).toBeVisible();
    });

    await test.step('Enregistrer le plan', async () => {
      await dialog.getByRole('button', { name: 'Enregistrer le plan' }).click();
      await expect(dialog).toBeHidden();
      await expect(row).toContainText('2 échéance(s)');
      saveState({ contract: { ...contract, customer } });
    });
  });

  test('C2.4 · activation du contrat (aucun bouton : API), puis avenant au plan', async ({ page }, testInfo) => {
    const contract = need(loadState().contract?.customer ? loadState().contract : undefined, 'le contrat avec son plan', `${PRODUCER} (C2.3)`);

    await test.step('Activer le contrat par l\'API (PATCH /ctc/financial-contracts/{id}/status) : pas de bouton dans l\'écran', async () => {
      testInfo.annotations.push({ type: 'lacune UI', description: "Le frontend n'a aucun bouton « Activer » du contrat financier ; activation par l'API." });
      const active = await api().setContractStatus('CTC_MANAGER', contract.id, 'ACTIVE');
      expect(active.status).toBe('ACTIVE');
    });

    await test.step('Le tableau affiche « Actif » et propose « Avenant »', async () => {
      await loginAs(page, 'CTC_MANAGER');
      await openAs(page, 'CTC_MANAGER', '/ctc/financials');
      const row = page.getByRole('row').filter({ hasText: contract.studyId.slice(0, 8) }).first();
      await expect(row).toContainText('Actif');
      await row.getByRole('button', { name: 'Avenant' }).click();
    });

    await test.step('L\'avenant exige un motif', async () => {
      const dialog = page.getByRole('dialog', { name: 'Plan de facturation' });
      await expect(dialog.getByText("Motif de l'avenant *")).toBeVisible();
      await expect(dialog.getByRole('button', { name: /Enregistrer l.avenant/ })).toBeDisabled();
      await dialog.getByRole('button', { name: 'Fermer' }).click();
    });
  });
});
