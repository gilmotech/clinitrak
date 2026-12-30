import { expect, Page, test } from '@playwright/test';
import { api } from '../support/api';
import { account } from '../support/env';
import { portalAccount, submitRequestViaUi } from '../support/flows';
import { requireEnvironment } from '../support/health';
import { waitForMail } from '../support/mailhog';
import { Role } from '../support/roles';
import { loadState, need, runId, saveState, uniq } from '../support/state';
import { loginAs, openAs } from '../support/ui';

/**
 * Scénario K — Entités destinataires configurables : ADMIN_TENANT crée une entité (code unique par exécution, rôle destinataire
 * CE_COORDINATOR), le portail la propose dans « Entité à contacter », une demande y est déposée et seul le rôle destinataire la
 * voit et la traite ; le CTC ne se désactive pas ; l'entité créée est désactivée en fin de scénario (et par le nettoyage final
 * si un test échoue avant) et disparaît du portail. Cas Pharmacie (PHARMACIST) et Facturation (CTC_COFI).
 * Chaque test enregistre ses effets dans `.state/run.json` (clé `entities`).
 */
requireEnvironment({ mail: true });

const PRODUCER = 'tests/11-entites-echange.spec.ts';
const PHARMACY_LABEL = 'Pharmacie';
const BILLING_LABEL = 'Facturation et comptabilité';
const ADMIN_PATH = '/admin/exchange-destinations';

/**
 * Code (`^[A-Z][A-Z0-9_]{1,49}$`) et libellé de l'entité de cette exécution : uniques par exécution, et par rejeu d'une
 * exécution conservée (`E2E_KEEP_STATE=1`, même identifiant d'exécution) grâce à un suffixe horodaté.
 */
function newEntityIdentity(): { code: string; label: string } {
  const suffix = Date.now().toString(36).toUpperCase();
  return { code: `E2E_${runId().toUpperCase()}_${suffix}`.slice(0, 50), label: `Entité E2E ${runId()} ${suffix}` };
}
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function entity(producer: string) {
  return need(loadState().entities, 'l\'entité du scénario K', `${PRODUCER} (${producer})`);
}

async function processAction(page: Page, label: string): Promise<void> {
  await page.getByRole('button', { name: label, exact: true }).click();
  const confirm = page.getByRole('dialog');
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Confirmer' }).click();
  await expect(confirm).toBeHidden();
}

/** Ligne de l'écran d'administration dont la colonne « Code » vaut exactement `code`. */
function destinationRow(page: Page, code: string) {
  return page.getByRole('row').filter({ has: page.getByRole('cell', { name: code, exact: true }) });
}

/** Libellés proposés par l'assistant du portail dans « Entité à contacter ». */
async function portalDestinationLabels(page: Page): Promise<string[]> {
  await page.goto('/exchange/submit');
  const box = page.getByTestId('destinations');
  await expect(box).toBeVisible();
  await expect(box.getByRole('radio').first()).toBeVisible();
  return (await box.getByRole('radio').allInnerTexts()).map(t => t.split('\n')[0].trim());
}

/** Rôles qui ne doivent pas voir une demande : ni dans la liste de l'API, ni par la messagerie (404). */
async function expectInvisible(roles: Role[], requestId: string): Promise<void> {
  for (const role of roles) {
    expect((await api().internalExchangeRequests(role)).find(r => r.id === requestId), `${role} voit la demande ${requestId}`).toBeUndefined();
    await api().call(role, 'GET', `/api/v1/exchange/internal/requests/${requestId}/messages`, { expect: [404] });
  }
}

// Les destinations Pharmacie et Facturation livrées inactives sont ouvertes pour le scénario puis refermées.
const openedByThisRun: string[] = [];

test.beforeAll(async () => {
  const all = await api().adminDestinations('ADMIN_TENANT');
  for (const code of ['PHARMACY', 'BILLING']) {
    const d = all.find(x => x.code === code);
    if (d && !d.active) {
      await api().updateDestination('ADMIN_TENANT', d, { active: true });
      openedByThisRun.push(code);
    }
  }
});

test.afterAll(async () => {
  const all = await api().adminDestinations('ADMIN_TENANT');
  for (const code of openedByThisRun) {
    const d = all.find(x => x.code === code);
    if (d?.active) {
      await api().updateDestination('ADMIN_TENANT', d, { active: false });
    }
  }
  const mine = all.find(x => x.code === loadState().entities?.code);
  if (mine?.active) {
    await api().updateDestination('ADMIN_TENANT', mine, { active: false });
  }
});

test.describe('K — Entités d\'échange configurables', () => {
  test('K1 · ADMIN_TENANT crée l\'entité (rôle destinataire CE_COORDINATOR) dans /admin/exchange-destinations', async ({ page }) => {
    const { code, label } = newEntityIdentity();
    saveState({ entities: { code, label } });   // enregistré avant la création : le nettoyage final retrouve l'entité même si ce test échoue
    await loginAs(page, 'ADMIN_TENANT');
    await openAs(page, 'ADMIN_TENANT', ADMIN_PATH);
    await expect(page.getByRole('heading', { name: "Entités d'échange" })).toBeVisible();
    await expect(destinationRow(page, 'CTC')).toBeVisible();

    await test.step('Le code doit respecter le format (message, enregistrement impossible)', async () => {
      await page.getByRole('button', { name: 'Nouvelle entité' }).click();
      await page.getByRole('textbox', { name: /^Code/ }).fill('1 mauvais code');
      await expect(page.getByText('Lettres majuscules, chiffres et _')).toBeVisible();
      await page.getByRole('textbox', { name: /^Libellé/ }).fill(label);
      await page.getByLabel('Coordinateur du comité d\'éthique', { exact: true }).check();
      await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    });

    await test.step('Code valide, libellé, description, rôle CE_COORDINATOR : Enregistrer', async () => {
      await page.getByRole('textbox', { name: /^Code/ }).fill(code);
      await page.getByRole('textbox', { name: /^Description/ }).fill('Entité créée par la recette E2E');
      await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
      await page.getByRole('button', { name: 'Enregistrer' }).click();
      await expect(destinationRow(page, code)).toBeVisible();
      await expect(destinationRow(page, code)).toContainText(label);
      await expect(destinationRow(page, code)).toContainText('Coordinateur du comité d\'éthique');
      await expect(destinationRow(page, code)).toContainText('Oui');
    });

    const created = (await api().adminDestinations('ADMIN_TENANT')).find(d => d.code === code)!;
    expect(created, `Entité ${code} absente de GET /admin/destinations`).toBeTruthy();
    expect(created.recipientRoles).toEqual(['ROLE_CE_COORDINATOR']);
    expect(created.active).toBe(true);
    saveState({ entities: { code, label, id: created.id } });
  });

  test('K2 · l\'entité apparaît dans « Entité à contacter » du portail ; le demandeur y envoie une demande', async ({ page }, testInfo) => {
    const state = entity('K1');
    const portal = await portalAccount(testInfo);
    const title = uniq('Demande entité E2E');
    const startedAt = Date.now() - 2_000;
    const requestId = await submitRequestViaUi(page, portal, title, { destinationLabel: state.label, typeLabel: "Demande d'information" });
    saveState({ entities: { ...state, requestId, title } });

    const token = (await api().loginExternal(portal.email, portal.password)).accessToken;
    await expect.poll(async () => (await api().externalRequest(token, requestId)).status, { timeout: 15_000 }).toBe('SUBMITTED');
    const dto = await api().externalRequest(token, requestId);
    expect(dto.destination).toBe(state.code);
    expect(dto.destinationLabel).toBe(state.label);
    expect((await api().exchangeDestinations(token)).map(d => d.code)).toContain(state.code);
    await page.goto('/exchange/tracking');
    await page.getByRole('row', { name: new RegExp(escape(title)) }).click();
    await expect(page.getByTestId('destination')).toHaveText(state.label);

    const mail = await waitForMail({ to: account('CE_COORDINATOR').email, subjectContains: 'Nouvelle demande d\'échange', after: startedAt }, 30_000);
    expect(mail, 'Aucun courriel de file pour CE_COORDINATOR').not.toBeNull();
    expect(mail!.body).toContain(requestId);
    expect(mail!.body).toContain(state.label);
  });

  test('K3 · seul le rôle destinataire (CE_COORDINATOR) la voit et la traite', async ({ page }) => {
    const state = entity('K1');
    const requestId = need(state.requestId, 'la demande de l\'entité', `${PRODUCER} (K2)`);
    const title = state.title!;

    await test.step('Rôles hors file : invisible (liste API et messagerie 404)', async () => {
      await expectInvisible(['CE_SECRETARY', 'PHARMACIST', 'CTC_COFI'], requestId);
      await api().call('CE_SECRETARY', 'PATCH', `/api/v1/exchange/internal/requests/${requestId}/status`, { data: { status: 'UNDER_REVIEW' }, expect: [403, 404] });
    });

    await test.step('Écran de CE_SECRETARY : la demande n\'est pas dans sa liste', async () => {
      await loginAs(page, 'CE_SECRETARY');
      await openAs(page, 'CE_SECRETARY', '/exchange-requests');
      await page.getByLabel('Recherche').fill(title);
      await expect(page.getByRole('row', { name: new RegExp(escape(title)) })).toHaveCount(0);
    });

    await test.step('CE_COORDINATOR : la voit dans la file, peut la prendre en charge', async () => {
      const me = await api().session('CE_COORDINATOR');
      const before = (await api().internalExchangeRequest('CE_COORDINATOR', requestId))!;
      expect(before, 'La demande de l\'entité est invisible du rôle destinataire').toBeTruthy();
      expect(before.canProcess).toBe(true);
      await loginAs(page, 'CE_COORDINATOR');
      await openAs(page, 'CE_COORDINATOR', '/exchange-requests');
      await page.getByLabel('Recherche').fill(title);
      const row = page.getByRole('row', { name: new RegExp(escape(title)) });
      await expect(row).toBeVisible();
      await expect(row.getByTestId('entity-cell')).toHaveText(state.label);
      await page.goto(`/exchange-requests/${requestId}`);
      await expect(page.getByTestId('destination')).toHaveText(state.label);
      await processAction(page, 'Prendre en charge');
      await expect.poll(async () => (await api().internalExchangeRequest('CE_COORDINATOR', requestId))?.assignedTo, { timeout: 15_000 }).toBe(me.userId);
      expect((await api().internalExchangeRequest('CE_COORDINATOR', requestId))!.status).toBe('UNDER_REVIEW');
    });

    await test.step('CTC_MANAGER garde l\'accès à toutes les destinations (documenté)', async () => {
      expect((await api().internalExchangeRequest('CTC_MANAGER', requestId))?.canProcess).toBe(true);
    });
  });

  test('K4 · le CTC ne peut pas être désactivé : son bouton « Désactiver » est désactivé (et le serveur refuse : 409)', async ({ page }) => {
    await loginAs(page, 'ADMIN_TENANT');
    await openAs(page, 'ADMIN_TENANT', ADMIN_PATH);
    const row = destinationRow(page, 'CTC');
    await expect(row).toBeVisible();
    await expect(row.getByRole('button', { name: 'Désactiver' })).toBeDisabled();
    await expect(row).toContainText('CTC ne peut pas être désactivée.');
    // Contrôle côté serveur : l'écran n'est pas la seule barrière
    const ctc = (await api().adminDestinations('ADMIN_TENANT')).find(d => d.code === 'CTC')!;
    await api().call('ADMIN_TENANT', 'PUT', `/api/v1/exchange/admin/destinations/${ctc.id}`, {
      data: { label: ctc.label, recipientRoles: ctc.recipientRoles, sortOrder: ctc.sortOrder, active: false }, expect: [409],
    });
    expect((await api().adminDestinations('ADMIN_TENANT')).find(d => d.code === 'CTC')!.active).toBe(true);
  });

  test('K5 · Pharmacie : PHARMACIST voit et traite une demande PHARMACY, pas une demande BILLING', async ({ page }, testInfo) => {
    const state = entity('K1');
    const portal = await portalAccount(testInfo);
    const pharmacyTitle = uniq('Demande pharmacie E2E');
    const billingTitle = uniq('Demande facturation E2E');
    const pharmacyRequestId = await submitRequestViaUi(page, portal, pharmacyTitle, { destinationLabel: PHARMACY_LABEL, typeLabel: "Demande d'information" });
    saveState({ entities: { ...state, pharmacyRequestId, pharmacyTitle } });
    const billingRequestId = await submitRequestViaUi(page, portal, billingTitle, { destinationLabel: BILLING_LABEL, typeLabel: "Demande d'information" });
    saveState({ entities: { ...loadState().entities!, billingRequestId, billingTitle } });

    const token = (await api().loginExternal(portal.email, portal.password)).accessToken;
    expect((await api().externalRequest(token, pharmacyRequestId)).destination).toBe('PHARMACY');
    expect((await api().externalRequest(token, billingRequestId)).destination).toBe('BILLING');

    await test.step('API : PHARMACIST voit PHARMACY (canProcess) et pas BILLING', async () => {
      const mine = (await api().internalExchangeRequest('PHARMACIST', pharmacyRequestId))!;
      expect(mine, 'La demande PHARMACY est invisible du pharmacien').toBeTruthy();
      expect(mine.canProcess).toBe(true);
      await expectInvisible(['PHARMACIST'], billingRequestId);
    });

    await test.step('Écran : liste filtrée, détail, prise en charge', async () => {
      const me = await api().session('PHARMACIST');
      await loginAs(page, 'PHARMACIST');
      await openAs(page, 'PHARMACIST', '/exchange-requests');
      await page.getByLabel('Recherche').fill(runId());
      await expect(page.getByRole('row', { name: new RegExp(escape(pharmacyTitle)) })).toBeVisible();
      await expect(page.getByRole('row', { name: new RegExp(escape(billingTitle)) })).toHaveCount(0);
      await page.goto(`/exchange-requests/${pharmacyRequestId}`);
      await expect(page.getByTestId('destination')).toHaveText(PHARMACY_LABEL);
      await processAction(page, 'Prendre en charge');
      await expect.poll(async () => (await api().internalExchangeRequest('PHARMACIST', pharmacyRequestId))?.assignedTo, { timeout: 15_000 }).toBe(me.userId);
      await page.goto(`/exchange-requests/${billingRequestId}`);
      await expect(page.getByRole('heading', { name: billingTitle })).toHaveCount(0);
    });
  });

  test('K6 · Facturation : CTC_COFI voit et traite une demande BILLING, pas une demande PHARMACY', async ({ page }) => {
    const state = entity('K1');
    const billingRequestId = need(state.billingRequestId, 'la demande BILLING', `${PRODUCER} (K5)`);
    const pharmacyRequestId = need(state.pharmacyRequestId, 'la demande PHARMACY', `${PRODUCER} (K5)`);
    const billingTitle = state.billingTitle!;
    const pharmacyTitle = state.pharmacyTitle!;

    const mine = (await api().internalExchangeRequest('CTC_COFI', billingRequestId))!;
    expect(mine, 'La demande BILLING est invisible de CTC_COFI').toBeTruthy();
    expect(mine.canProcess).toBe(true);
    await expectInvisible(['CTC_COFI'], pharmacyRequestId);

    const me = await api().session('CTC_COFI');
    await loginAs(page, 'CTC_COFI');
    await openAs(page, 'CTC_COFI', '/exchange-requests');
    await page.getByLabel('Recherche').fill(runId());
    await expect(page.getByRole('row', { name: new RegExp(escape(billingTitle)) })).toBeVisible();
    await expect(page.getByRole('row', { name: new RegExp(escape(pharmacyTitle)) })).toHaveCount(0);
    await page.goto(`/exchange-requests/${billingRequestId}`);
    await expect(page.getByTestId('destination')).toHaveText(BILLING_LABEL);
    await processAction(page, 'Prendre en charge');
    await expect.poll(async () => (await api().internalExchangeRequest('CTC_COFI', billingRequestId))?.assignedTo, { timeout: 15_000 }).toBe(me.userId);
  });

  test('K7 · ADMIN_TENANT désactive l\'entité créée : elle disparaît du portail, sa demande reste traitable', async ({ page }, testInfo) => {
    const state = entity('K1');
    const requestId = need(state.requestId, 'la demande de l\'entité', `${PRODUCER} (K2)`);
    const portal = await portalAccount(testInfo);

    await loginAs(page, 'ADMIN_TENANT');
    await openAs(page, 'ADMIN_TENANT', ADMIN_PATH);
    const row = destinationRow(page, state.code);
    await expect(row).toContainText('Oui');
    await row.getByRole('button', { name: 'Désactiver' }).click();
    await expect(row).toContainText('Non');
    await expect(row.getByRole('button', { name: 'Activer' })).toBeVisible();
    saveState({ entities: { ...state, deactivated: true } });
    expect((await api().adminDestinations('ADMIN_TENANT')).find(d => d.code === state.code)!.active).toBe(false);

    await test.step('Portail : l\'entité n\'est plus proposée (écran et API)', async () => {
      const token = (await api().loginExternal(portal.email, portal.password)).accessToken;
      expect((await api().exchangeDestinations(token)).map(d => d.code)).not.toContain(state.code);
      await page.goto('/exchange/login');
      await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
      await page.getByLabel('Email').fill(portal.email);
      await page.getByRole('textbox', { name: 'Mot de passe' }).fill(portal.password);
      await page.getByRole('button', { name: 'Se connecter' }).click();
      await expect(page).toHaveURL(/\/exchange\/tracking/);
      const labels = await portalDestinationLabels(page);
      expect(labels, 'La liste du portail doit rester non vide (CTC au moins)').toContain('Comité d\'éthique');
      expect(labels).not.toContain(state.label);
    });

    await test.step('Une demande déjà déposée reste traitable par le rôle destinataire', async () => {
      const dto = (await api().internalExchangeRequest('CE_COORDINATOR', requestId))!;
      expect(dto, 'La demande a disparu de la file après la désactivation').toBeTruthy();
      expect(dto.canProcess).toBe(true);
    });
  });
});
