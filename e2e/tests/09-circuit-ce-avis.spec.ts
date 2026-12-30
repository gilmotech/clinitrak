import { expect, Page, test } from '@playwright/test';
import { api } from '../support/api';
import { account } from '../support/env';
import { createStudyViaUi, CTC_DESTINATION_LABEL, loginPortal, portalAccount, submitRequestViaUi } from '../support/flows';
import { requireEnvironment } from '../support/health';
import { waitForMail } from '../support/mailhog';
import { loadState, need, saveState, uniq } from '../support/state';
import { choose, loginAs, openAs } from '../support/ui';

/**
 * Scénario I — Circuit CTC vers comité d'éthique avec avis officiel : une demande du portail adressée au CTC est prise en
 * charge par CTC_MANAGER (pas par le coordinateur), transmise à CE_SECRETARY (« Transmettre au CE »), qui reste en lecture seule
 * (canProcess faux) mais rend un avis ; CTC_MANAGER le lit et reçoit un courriel sans le texte de l'avis ; le demandeur externe
 * sait seulement qu'un avis a été rendu ; CTC_MANAGER accepte et crée l'étude liée.
 * Chaque test enregistre ses effets dans `.state/run.json` (clé `circuitCe`).
 */
requireEnvironment({ mail: true });

const PRODUCER = 'tests/09-circuit-ce-avis.spec.ts';
const OPINION = 'Avis E2E : le protocole est conforme, sous réserve du suivi des événements indésirables.';

function circuit(producer: string) {
  return need(loadState().circuitCe, 'la demande du scénario I', `${PRODUCER} (${producer})`);
}

/** Clique une action de traitement puis la confirme dans la boîte `alertdialog`. */
async function processAction(page: Page, label: string): Promise<void> {
  await page.getByRole('button', { name: label, exact: true }).click();
  const confirm = page.getByRole('dialog');
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Confirmer' }).click();
  await expect(confirm).toBeHidden();
}

/** Boutons de traitement, d'attribution et de liaison qu'un utilisateur sans `canProcess` ni `canAssign` ne doit jamais voir. */
const PROCESSING_BUTTONS = ['Prendre en charge', 'Accepter', 'Demander des informations', 'Rejeter', 'Attribuer à…', 'Transmettre au CE', 'Lier à une étude existante'];

test.describe('I — Circuit CTC vers comité d\'éthique avec avis', () => {
  test('I1 · le demandeur externe choisit « Entité à contacter » = CTC dans le portail et soumet', async ({ page }, testInfo) => {
    const portal = await portalAccount(testInfo);
    const title = uniq('Demande circuit CE');
    const requestId = await submitRequestViaUi(page, portal, title, { destinationLabel: CTC_DESTINATION_LABEL });
    saveState({ circuitCe: { requestId, title } });

    const token = (await api().loginExternal(portal.email, portal.password)).accessToken;
    const dto = await api().externalRequest(token, requestId);
    expect(dto.destination).toBe('CTC');
    await expect.poll(async () => (await api().externalRequest(token, requestId)).status, { timeout: 15_000 }).toBe('SUBMITTED');
    await page.goto('/exchange/tracking');
    await page.getByRole('row', { name: new RegExp(title) }).click();
    await expect(page.getByTestId('destination')).toHaveText(CTC_DESTINATION_LABEL);
  });

  test('I2 · CTC_MANAGER (pas le coordinateur) prend la demande en charge : il en est le propriétaire', async ({ page }) => {
    const { requestId, title } = circuit('I1');
    const me = await api().session('CTC_MANAGER');
    await loginAs(page, 'CTC_MANAGER');
    await openAs(page, 'CTC_MANAGER', `/exchange-requests/${requestId}`);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.getByTestId('owner')).toHaveText('Non attribuée');
    await processAction(page, 'Prendre en charge');

    await expect.poll(async () => (await api().internalExchangeRequest('CTC_MANAGER', requestId))?.assignedTo, { timeout: 15_000 }).toBe(me.userId);
    const dto = (await api().internalExchangeRequest('CTC_MANAGER', requestId))!;
    expect(dto.status).toBe('UNDER_REVIEW');
    expect(dto.destination).toBe('CTC');
    expect(dto.canProcess).toBe(true);
    expect(dto.assignedTo, 'La demande ne doit pas appartenir au coordinateur').not.toBe((await api().session('CTC_COORDINATOR')).userId);
    await expect(page.getByTestId('owner')).toHaveText(dto.assignedToName!);
    await expect(page.getByTestId('forwarded-by'), 'Prise en charge par soi-même : pas de « Transmise par »').toHaveCount(0);
  });

  test('I3 · CTC_MANAGER la transmet à CE_SECRETARY par « Transmettre au CE » ; un courriel d\'attribution arrive', async ({ page }) => {
    const state = circuit('I1');
    const secretary = account('CE_SECRETARY');
    const secretaryId = (await api().session('CE_SECRETARY')).userId;
    const me = await api().session('CTC_MANAGER');
    const startedAt = Date.now() - 2_000;

    await loginAs(page, 'CTC_MANAGER');
    await openAs(page, 'CTC_MANAGER', `/exchange-requests/${state.requestId}`);
    await page.getByRole('button', { name: 'Transmettre au CE' }).click();
    await expect(page.getByTestId('assign-panel')).toBeVisible();
    // Le panneau « comité » ne propose que des rôles du comité d'éthique
    await page.getByTestId('assign-panel').getByRole('combobox').click();
    const people = (await page.getByRole('option').allInnerTexts()).map(o => o.trim());
    expect(people.length, 'Aucun utilisateur du comité proposé').toBeGreaterThan(0);
    expect(people.every(o => /comité d.éthique/i.test(o)), `Le panneau « Transmettre au CE » propose des rôles hors comité : ${people.join(' | ')}`).toBe(true);
    const assignable = await api().call<{ id: string; displayName: string }[]>('CTC_MANAGER', 'GET', '/api/v1/users/assignable');
    const secretaryName = assignable.find(u => u.id === secretaryId)!.displayName;
    await page.getByRole('option', { name: new RegExp(secretaryName) }).first().click();
    await page.getByRole('button', { name: 'Transmettre', exact: true }).click();
    saveState({ circuitCe: { ...state, forwardedAt: startedAt } });
    await expect(page.getByRole('status').filter({ hasText: 'Demande transmise à' })).toBeVisible();

    await expect.poll(async () => (await api().internalExchangeRequest('CTC_MANAGER', state.requestId))?.assignedTo, { timeout: 15_000 }).toBe(secretaryId);
    const dto = (await api().internalExchangeRequest('CTC_MANAGER', state.requestId))!;
    expect(dto.assignedBy).toBe(me.userId);
    await expect(page.getByTestId('owner')).toContainText(dto.assignedToName!);
    await expect(page.getByTestId('forwarded-by')).toContainText(`Transmise par ${dto.assignedByName}`);

    const mail = await waitForMail({ to: secretary.email, subjectContains: 'attribuée', after: startedAt }, 30_000);
    expect(mail, `Aucun courriel d'attribution pour ${secretary.email} dans MailHog après ${new Date(startedAt).toISOString()}`).not.toBeNull();
    expect(mail!.body).toContain(state.requestId);
    expect(mail!.body, 'Le courriel d\'attribution ne doit pas contenir le titre de la demande').not.toContain(state.title);
  });

  test('I4 · CE_SECRETARY est en lecture seule sur cette demande CTC mais rend un avis (verdict + commentaire)', async ({ page }) => {
    const state = circuit('I1');
    need(state.forwardedAt, 'la transmission au CE', `${PRODUCER} (I3)`);
    await loginAs(page, 'CE_SECRETARY');
    await openAs(page, 'CE_SECRETARY', `/exchange-requests/${state.requestId}`);
    await expect(page.getByRole('heading', { name: state.title })).toBeVisible();

    await test.step('Droits du serveur : canProcess faux, canOpine vrai, canAssign faux', async () => {
      const dto = (await api().internalExchangeRequest('CE_SECRETARY', state.requestId))!;
      expect(dto, 'La demande transmise est invisible de CE_SECRETARY').toBeTruthy();
      expect(dto.destination).toBe('CTC');
      expect(dto.canProcess).toBe(false);
      expect(dto.canOpine).toBe(true);
      expect(dto.canAssign).toBe(false);
    });

    await test.step('Écran : aucun bouton de traitement, d\'attribution ni de liaison ; messagerie ouverte', async () => {
      for (const label of PROCESSING_BUTTONS) {
        await expect(page.getByRole('button', { name: label }), `Le bouton « ${label} » est visible pour CE_SECRETARY`).toHaveCount(0);
      }
      await expect(page.getByRole('link', { name: "Créer l'étude" })).toHaveCount(0);
      await expect(page.getByRole('region', { name: 'Messagerie' })).toBeVisible();
    });

    await test.step('Statut inchangeable par l\'API (403)', async () => {
      await api().call('CE_SECRETARY', 'PATCH', `/api/v1/exchange/internal/requests/${state.requestId}/status`, { data: { status: 'REJECTED' }, expect: [403] });
      expect((await api().internalExchangeRequest('CE_SECRETARY', state.requestId))!.status).toBe('UNDER_REVIEW');
    });

    await test.step('Rendre un avis : verdict et commentaire obligatoires', async () => {
      const form = page.getByTestId('opinion-form');
      await expect(form).toBeVisible();
      const submit = form.getByRole('button', { name: "Rendre l'avis" });
      await expect(submit, 'Le bouton doit rester désactivé sans verdict ni commentaire').toBeDisabled();
      await choose(page, form.locator('gds-select'), 'Favorable');
      await expect(submit, 'Le commentaire est obligatoire').toBeDisabled();
      await form.getByLabel('Commentaire (obligatoire)').fill(OPINION);
      await expect(submit).toBeEnabled();
      await submit.click();
      saveState({ circuitCe: { ...state, opinionComment: OPINION } });
      await expect(page.getByTestId('opinions')).toContainText(OPINION);
      await expect(page.getByTestId('opinions')).toContainText('Favorable');
    });

    await test.step('Côté API : l\'avis est enregistré', async () => {
      const list = await api().opinions('CE_SECRETARY', state.requestId);
      expect(list.filter(o => o.comment === OPINION && o.verdict === 'FAVORABLE')).toHaveLength(1);
      const dto = (await api().internalExchangeRequest('CE_SECRETARY', state.requestId))!;
      expect(dto.latestOpinionVerdict).toBe('FAVORABLE');
      expect(dto.committeeOpinionReceived).toBe(true);
    });
  });

  test('I5 · CTC_MANAGER voit l\'avis dans « Avis du comité » et reçoit un courriel sans le texte de l\'avis', async ({ page }) => {
    const state = circuit('I1');
    need(state.opinionComment, 'l\'avis du comité', `${PRODUCER} (I4)`);
    const manager = account('CTC_MANAGER');
    await loginAs(page, 'CTC_MANAGER');
    await openAs(page, 'CTC_MANAGER', `/exchange-requests/${state.requestId}`);

    const section = page.getByRole('region', { name: 'Avis du comité' });
    await expect(section).toBeVisible();
    await expect(section.getByTestId('opinions')).toContainText('Favorable');
    await expect(section.getByTestId('opinions')).toContainText(OPINION);
    await expect(page.getByTestId('opinion-form'), 'CTC_MANAGER ne doit pas pouvoir rendre un avis').toHaveCount(0);

    const mail = await waitForMail({ to: manager.email, subjectContains: 'Avis du comité', after: state.forwardedAt }, 30_000);
    expect(mail, `Aucun courriel d'avis pour ${manager.email} dans MailHog après la transmission`).not.toBeNull();
    expect(mail!.body, 'Le courriel doit renvoyer à la demande').toContain(state.requestId);
    expect(mail!.body, 'Le texte de l\'avis ne doit pas figurer dans le courriel').not.toContain('conforme');
    expect(mail!.body, 'Le verdict ne doit pas figurer dans le courriel').not.toMatch(/favorable/i);
    expect(mail!.body, 'Le titre de la demande ne doit pas figurer dans le courriel').not.toContain(state.title);
  });

  test('I6 · le demandeur externe voit « Le comité d\'éthique a rendu son avis », jamais le verdict ni le texte', async ({ page }) => {
    const state = circuit('I1');
    need(state.opinionComment, 'l\'avis du comité', `${PRODUCER} (I4)`);
    const portal = need(loadState().portal, 'le compte externe', `${PRODUCER} (I1)`);
    const token = (await api().loginExternal(portal.email, portal.password)).accessToken;

    await test.step('API externe : seulement le booléen', async () => {
      const dto = await api().externalRequest(token, state.requestId);
      expect(dto.committeeOpinionReceived).toBe(true);
      expect(dto.latestOpinionVerdict ?? null).toBeNull();
      expect(dto.opinionsCount ?? 0).toBe(0);
      expect(dto.assignedBy ?? null).toBeNull();
      expect(JSON.stringify(dto)).not.toContain('conforme');
      await api().call<unknown>({ externalToken: token }, 'GET', `/api/v1/exchange/requests/${state.requestId}/opinions`, { expect: [401, 403, 404] });
    });

    await test.step('Écran de suivi', async () => {
      await loginPortal(page, portal);
      await page.getByRole('row', { name: new RegExp(state.title) }).click();
      await expect(page.getByTestId('opinion-received')).toContainText("Le comité d'éthique a rendu son avis");
      const text = await page.locator('body').innerText();
      expect(text, 'Le verdict est visible du demandeur').not.toMatch(/favorable/i);
      expect(text, 'Le texte de l\'avis est visible du demandeur').not.toContain('conforme');
    });
  });

  test('I7 · CTC_MANAGER accepte la demande et crée l\'étude liée', async ({ page }) => {
    const state = circuit('I1');
    need(state.opinionComment, 'l\'avis du comité', `${PRODUCER} (I4)`);
    await loginAs(page, 'CTC_MANAGER');
    await openAs(page, 'CTC_MANAGER', `/exchange-requests/${state.requestId}`);
    await processAction(page, 'Accepter');
    await expect.poll(async () => (await api().internalExchangeRequest('CTC_MANAGER', state.requestId))?.status, { timeout: 15_000 }).toBe('ACCEPTED');

    const study = await createStudyViaUi(page, { title: state.title, sponsor: 'Pharma E2E', principalInvestigator: 'Dr. Portail', fromRequestId: state.requestId });
    saveState({ circuitCe: { ...loadState().circuitCe!, study } });
    expect.soft(study.linkedToRequest, 'La liaison automatique après création a échoué pour CTC_MANAGER').toBe(true);
    expect((await api().internalExchangeRequest('CTC_MANAGER', state.requestId))?.internalStudyId).toBe(study.id);
  });

  test('I8 · API : CTC_MANAGER ne peut pas créer d\'avis (403) ; un avis est immuable (ni PUT ni DELETE)', async () => {
    const state = circuit('I1');
    need(state.opinionComment, 'l\'avis du comité', `${PRODUCER} (I4)`);
    const url = `/api/v1/exchange/requests/${state.requestId}/opinions`;
    const before = await api().opinions('CTC_MANAGER', state.requestId);
    expect(before.length).toBeGreaterThan(0);
    const first = before[0];

    await test.step('POST par CTC_MANAGER et CTC_COORDINATOR -> 403, aucun avis ajouté', async () => {
      for (const role of ['CTC_MANAGER', 'CTC_COORDINATOR'] as const) {
        await api().call(role, 'POST', url, { data: { verdict: 'FAVORABLE', comment: `Tentative interdite de ${role}` }, expect: [403] });
      }
      expect(await api().opinions('CTC_MANAGER', state.requestId)).toHaveLength(before.length);
    });

    await test.step('PUT et DELETE sur un avis : refusés, l\'avis reste identique', async () => {
      for (const method of ['PUT', 'DELETE'] as const) {
        for (const role of ['CE_SECRETARY', 'CTC_MANAGER'] as const) {
          await api().call<unknown>(role, method, `${url}/${first.id}`, { data: { verdict: 'UNFAVORABLE', comment: 'Modification interdite' }, expect: [403, 404, 405] });
        }
      }
      const after = (await api().opinions('CTC_MANAGER', state.requestId)).find(o => o.id === first.id)!;
      expect(after).toEqual(first);
    });

    await test.step('Une demande ACCEPTED n\'accepte plus d\'avis (409)', async () => {
      await api().call('CE_SECRETARY', 'POST', url, { data: { verdict: 'FAVORABLE', comment: 'Trop tard' }, expect: [409] });
      expect(await api().opinions('CTC_MANAGER', state.requestId)).toHaveLength(before.length);
    });
  });
});

