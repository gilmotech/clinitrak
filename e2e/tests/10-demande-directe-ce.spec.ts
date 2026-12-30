import { expect, Page, test } from '@playwright/test';
import { api } from '../support/api';
import { account } from '../support/env';
import { loginPortal, portalAccount, submitRequestViaUi } from '../support/flows';
import { requireEnvironment } from '../support/health';
import { listMessages, waitForMail } from '../support/mailhog';
import { loadState, need, saveState, uniq } from '../support/state';
import { choose, loginAs, openAs, ph } from '../support/ui';

/**
 * Scénario J — Demande adressée directement au comité d'éthique : le demandeur choisit « Comité d'éthique » dans le portail ;
 * les secrétaires du CE sont prévenues (lien seulement), la demande est dans la file commune sans attribution ; CE_SECRETARY la
 * prend en charge, échange par la messagerie, rend un avis puis l'accepte ; CE_COORDINATOR la voit aussi, le pharmacien non ;
 * elle peut ensuite être liée à une étude existante. Chaque test enregistre ses effets dans `.state/run.json` (clé `directCe`).
 */
requireEnvironment({ mail: true });

const PRODUCER = 'tests/10-demande-directe-ce.spec.ts';
const CE_LABEL = "Comité d'éthique";
const OPINION = 'Avis E2E direct : le dossier est complet, aucune réserve.';
const REPLY = 'Réponse du demandeur E2E : le protocole amendé est joint.';

function direct(producer: string) {
  return need(loadState().directCe, 'la demande du scénario J', `${PRODUCER} (${producer})`);
}

async function processAction(page: Page, label: string): Promise<void> {
  await page.getByRole('button', { name: label, exact: true }).click();
  const confirm = page.getByRole('dialog');
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Confirmer' }).click();
  await expect(confirm).toBeHidden();
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test.describe('J — Demande directe au comité d\'éthique', () => {
  test('J1 · le demandeur choisit « Comité d\'éthique » ; les secrétaires du CE reçoivent un courriel (lien, jamais le titre)', async ({ page }, testInfo) => {
    const portal = await portalAccount(testInfo);
    const title = uniq('Demande directe CE');
    const startedAt = Date.now() - 2_000;
    const requestId = await submitRequestViaUi(page, portal, title, { destinationLabel: CE_LABEL, typeLabel: "Demande d'information" });
    saveState({ directCe: { requestId, title, submittedAt: startedAt } });

    const token = (await api().loginExternal(portal.email, portal.password)).accessToken;
    await expect.poll(async () => (await api().externalRequest(token, requestId)).status, { timeout: 15_000 }).toBe('SUBMITTED');
    const dto = await api().externalRequest(token, requestId);
    expect(dto.destination).toBe('ETHICS_COMMITTEE');
    expect(dto.destinationLabel).toBe(CE_LABEL);
    await page.goto('/exchange/tracking');
    await page.getByRole('row', { name: new RegExp(escape(title)) }).click();
    await expect(page.getByTestId('destination')).toHaveText(CE_LABEL);

    await test.step('Un courriel par secrétaire / coordinateur du CE : lien et libellé de la destination, jamais le titre', async () => {
      for (const role of ['CE_SECRETARY', 'CE_COORDINATOR'] as const) {
        const { email } = account(role);
        const mail = await waitForMail({ to: email, subjectContains: 'Nouvelle demande d\'échange', after: startedAt }, 30_000);
        expect(mail, `Aucun courriel « nouvelle demande » pour ${role} <${email}> dans MailHog`).not.toBeNull();
        expect(mail!.body).toContain(requestId);
        expect(mail!.body).toContain(CE_LABEL);
        expect(mail!.body, `Le titre de la demande figure dans le courriel de ${role}`).not.toContain(title);
      }
    });

    await test.step('Pas de courriel de file pour le pharmacien ni pour CTC_MANAGER (hors rôles destinataires)', async () => {
      const notified = (await listMessages(100)).filter(m => Date.parse(m.created) >= startedAt && m.body.includes(requestId));
      for (const role of ['PHARMACIST', 'CTC_MANAGER'] as const) {
        expect(notified.filter(m => m.to.includes(account(role).email.toLowerCase())), `${role} a reçu un courriel pour la demande du comité`).toHaveLength(0);
      }
    });
  });

  test('J2 · CE_SECRETARY la voit dans la file commune sans attribution, puis la prend en charge', async ({ page }) => {
    const { requestId, title } = direct('J1');
    const me = await api().session('CE_SECRETARY');
    await loginAs(page, 'CE_SECRETARY');
    await openAs(page, 'CE_SECRETARY', '/exchange-requests');

    await test.step('Liste : ligne sans propriétaire, entité « Comité d\'éthique »', async () => {
      await page.getByLabel('Recherche').fill(title);
      const row = page.getByRole('row', { name: new RegExp(escape(title)) });
      await expect(row).toBeVisible();
      await expect(row.getByTestId('entity-cell')).toHaveText(CE_LABEL);
      await expect(row.getByRole('cell').nth(5)).toHaveText('—');
    });

    await test.step('Détail : non attribuée, droits de traitement ouverts (canProcess)', async () => {
      const before = (await api().internalExchangeRequest('CE_SECRETARY', requestId))!;
      expect(before.assignedTo ?? null).toBeNull();
      expect(before.canProcess).toBe(true);
      expect(before.canOpine).toBe(true);
      await page.goto(`/exchange-requests/${requestId}`);
      await expect(page.getByTestId('owner')).toHaveText('Non attribuée');
      await expect(page.getByTestId('destination')).toHaveText(CE_LABEL);
      await expect(page.getByRole('button', { name: 'Prendre en charge', exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: "Créer l'étude" }), 'La création d\'étude est réservée au CTC').toHaveCount(0);
    });

    await test.step('Prendre en charge : elle devient propriétaire', async () => {
      await processAction(page, 'Prendre en charge');
      await expect.poll(async () => (await api().internalExchangeRequest('CE_SECRETARY', requestId))?.assignedTo, { timeout: 15_000 }).toBe(me.userId);
      expect((await api().internalExchangeRequest('CE_SECRETARY', requestId))!.status).toBe('UNDER_REVIEW');
      await expect(page.getByTestId('owner')).toContainText((await api().internalExchangeRequest('CE_SECRETARY', requestId))!.assignedToName!);
    });
  });

  test('J3 · échange par la messagerie : CE_SECRETARY écrit, le demandeur répond depuis le portail', async ({ page }) => {
    const { requestId, title } = direct('J1');
    const portal = need(loadState().portal, 'le compte externe', 'tests/02-demande-etude-portail.spec.ts (A1) ou ' + PRODUCER + ' (J1)');
    const question = `Question du comité E2E ${loadState().runId} : merci de préciser le calendrier.`;

    await loginAs(page, 'CE_SECRETARY');
    await openAs(page, 'CE_SECRETARY', `/exchange-requests/${requestId}`);
    await page.getByLabel('Votre message').fill(question);
    await page.getByRole('button', { name: 'Envoyer' }).click();
    await expect(page.getByTestId('messages')).toContainText(question);

    await loginPortal(page, portal);
    await page.goto(`/exchange/messages/${requestId}`);
    await expect(page.getByText(question)).toBeVisible();
    await ph(page, 'Écrivez votre message...').fill(REPLY);
    await page.getByRole('button', { name: 'Envoyer' }).click();
    await expect(page.getByText(REPLY)).toBeVisible();

    await loginAs(page, 'CE_SECRETARY');
    await openAs(page, 'CE_SECRETARY', `/exchange-requests/${requestId}`);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.getByTestId('messages')).toContainText(REPLY);
  });

  test('J4 · CE_SECRETARY rend un avis puis accepte la demande', async ({ page }) => {
    const state = direct('J1');
    await loginAs(page, 'CE_SECRETARY');
    await openAs(page, 'CE_SECRETARY', `/exchange-requests/${state.requestId}`);

    const form = page.getByTestId('opinion-form');
    await choose(page, form.locator('gds-select'), 'Favorable');
    await form.getByLabel('Commentaire (obligatoire)').fill(OPINION);
    await form.getByRole('button', { name: "Rendre l'avis" }).click();
    saveState({ directCe: { ...state, opinionComment: OPINION } });
    await expect(page.getByTestId('opinions')).toContainText(OPINION);
    await expect(page.getByTestId('opinions')).toContainText('Favorable');

    await processAction(page, 'Accepter');
    await expect.poll(async () => (await api().internalExchangeRequest('CE_SECRETARY', state.requestId))?.status, { timeout: 15_000 }).toBe('ACCEPTED');
    const dto = (await api().internalExchangeRequest('CE_SECRETARY', state.requestId))!;
    expect(dto.opinionsCount).toBe(1);
    expect(dto.latestOpinionVerdict).toBe('FAVORABLE');
  });

  test('J5 · CE_COORDINATOR la voit aussi ; le pharmacien ne la voit pas (liste, détail, API 404)', async ({ page }) => {
    const state = direct('J1');
    need(state.opinionComment, 'l\'avis du comité', `${PRODUCER} (J4)`);

    await test.step('CE_COORDINATOR : dans la liste, avec les droits de la file et l\'avis lu', async () => {
      const dto = (await api().internalExchangeRequest('CE_COORDINATOR', state.requestId))!;
      expect(dto, 'La demande directe au CE est invisible de CE_COORDINATOR').toBeTruthy();
      expect(dto.canProcess).toBe(true);
      await loginAs(page, 'CE_COORDINATOR');
      await openAs(page, 'CE_COORDINATOR', '/exchange-requests');
      await page.getByLabel('Recherche').fill(state.title);
      await expect(page.getByRole('row', { name: new RegExp(escape(state.title)) })).toBeVisible();
      await page.goto(`/exchange-requests/${state.requestId}`);
      await expect(page.getByRole('heading', { name: state.title })).toBeVisible();
      await expect(page.getByTestId('opinions')).toContainText(OPINION);
      expect((await api().opinions('CE_COORDINATOR', state.requestId))).toHaveLength(1);
    });

    await test.step('PHARMACIST : ni dans la liste API, ni dans l\'écran, ni par les endpoints de la demande (404)', async () => {
      expect((await api().internalExchangeRequests('PHARMACIST')).find(r => r.id === state.requestId)).toBeUndefined();
      const base = `/api/v1/exchange/internal/requests/${state.requestId}`;
      await api().call('PHARMACIST', 'GET', `${base}/messages`, { expect: [404] });
      await api().call('PHARMACIST', 'GET', `/api/v1/exchange/requests/${state.requestId}/opinions`, { expect: [404] });
      await api().call('PHARMACIST', 'POST', `/api/v1/exchange/requests/${state.requestId}/opinions`, { data: { verdict: 'FAVORABLE', comment: 'Intrusion' }, expect: [404] });
      expect((await api().opinions('CE_SECRETARY', state.requestId))).toHaveLength(1);

      await loginAs(page, 'PHARMACIST');
      await openAs(page, 'PHARMACIST', '/exchange-requests');
      await page.getByLabel('Recherche').fill(state.title);
      await expect(page.getByRole('row', { name: new RegExp(escape(state.title)) })).toHaveCount(0);
      await page.goto(`/exchange-requests/${state.requestId}`);
      await expect(page.getByRole('heading', { name: state.title })).toHaveCount(0);
    });
  });

  test('J6 · après acceptation, CE_SECRETARY la lie à une étude existante (« Lier à une étude existante »)', async ({ page }) => {
    const state = direct('J1');
    need(state.opinionComment, 'l\'avis du comité', `${PRODUCER} (J4)`);
    const studyTitle = uniq('Étude existante pour demande directe CE');
    const study = await api().createStudy('CTC_PM', {
      title: studyTitle, studyType: 'INTERVENTIONAL', sponsorType: 'COMMERCIAL', sponsor: 'Sponsor E2E',
      principalInvestigator: 'Dr. E2E', phase: 'PHASE_2', isSponsorCusl: false,
    });
    saveState({ directCe: { ...loadState().directCe!, study: { id: study.id, number: study.studyNumber, title: studyTitle } } });

    await loginAs(page, 'CE_SECRETARY');
    await openAs(page, 'CE_SECRETARY', `/exchange-requests/${state.requestId}`);
    await page.getByRole('button', { name: 'Lier à une étude existante' }).click();
    await page.locator('#xr-study-q').fill(studyTitle);
    await page.getByRole('button', { name: 'Rechercher', exact: true }).click();
    const item = page.getByTestId('link-panel').getByRole('listitem').filter({ hasText: studyTitle });
    await expect(item).toBeVisible();
    await item.getByRole('button', { name: 'Lier cette étude' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Étude liée à la demande.' })).toBeVisible();

    expect((await api().internalExchangeRequest('CE_SECRETARY', state.requestId))!.internalStudyId).toBe(study.id);
    await expect(page.getByRole('link', { name: "Voir la fiche de l'étude" })).toBeVisible();
  });
});
