import { execSync } from 'child_process';
import { expect, test } from '@playwright/test';
import { api } from '../support/api';
import { env } from '../support/env';
import { changeStudyStatusViaUi, createStudyViaUi } from '../support/flows';
import { requireEnvironment } from '../support/health';
import { verificationToken, waitForMail } from '../support/mailhog';
import { loadState, need, runId, saveState, uniq } from '../support/state';
import { choose, clearSession, loginAs } from '../support/ui';

/**
 * Scénario A — Demande d'étude par le portail externe, puis création de l'étude et soumission.
 * (Étape 2 de docs/RECETTE-FLUX.md.) Il n'existe pas d'écran du personnel pour traiter les demandes d'échange :
 * le traitement passe par l'API interne d'exchange-service (étape A3).
 */
requireEnvironment({ mail: true });

const PRODUCER = 'tests/02-demande-etude-portail.spec.ts';

function portalAccount() {
  const state = loadState();
  return state.portal ?? { email: `sponsor.${runId()}@e2e.clinitrak.local`, password: `Sp0ns0r!${runId()}` };
}

test.describe('A — Demande d\'étude via le portail externe', () => {
  test('A1 · le sponsor s\'inscrit, valide son e-mail (MailHog) et se connecte', async ({ page }) => {
    const portal = portalAccount();
    saveState({ portal });

    await test.step('Inscription sur /exchange/register', async () => {
      await clearSession(page);
      await page.goto('/exchange/register');
      await page.locator('#firstName').fill('Sophie');
      await page.locator('#lastName').fill(`Sponsor ${runId()}`);
      await page.locator('#email').fill(portal.email);
      await page.locator('#organization').fill('Pharma E2E');
      await choose(page, page.locator('p-dropdown'), 'Firme pharmaceutique');
      await page.locator('#password').fill(portal.password);
      await page.getByRole('button', { name: 'Créer mon compte' }).click();
      await expect(page.getByText('Vérifiez votre email')).toBeVisible();
    });

    await test.step('Lire le courriel de vérification dans MailHog et valider l\'adresse', async () => {
      const mail = await waitForMail({ to: portal.email }, 20_000);
      if (mail) {
        const token = verificationToken(mail);
        expect(token, `Aucun jeton de vérification dans le courriel « ${mail.subject} » :\n${mail.body.slice(0, 800)}`).not.toBeNull();
        const verified = (await api().verifyExternal(token!)) as { verifiedEmail: boolean };
        expect(verified.verifiedEmail).toBe(true);
      } else if (env.verifyCommand) {
        // Dérogation explicite : le courriel n'est pas envoyé par le backend, la vérification est forcée en base.
        test.info().annotations.push({ type: 'dérogation', description: `Aucun courriel de vérification reçu ; vérification forcée par E2E_VERIFY_COMMAND` });
        execSync(env.verifyCommand.replace('{email}', portal.email), { stdio: 'inherit' });
      } else {
        throw new Error(
          `Aucun courriel de vérification pour ${portal.email} dans MailHog après 20 s. ` +
          `ExternalUserService.register() ne l'envoie pas encore (TODO dans le code) : sans courriel, un compte externe ne peut pas être vérifié ` +
          `ni se connecter. Pour dérouler la suite quand même, définissez E2E_VERIFY_COMMAND (voir README).`);
      }
    });

    await test.step('Connexion sur /exchange/login', async () => {
      await page.goto('/exchange/login');
      await page.locator('#email').fill(portal.email);
      await page.locator('#password').fill(portal.password);
      await page.getByRole('button', { name: 'Se connecter' }).click();
      await expect(page).toHaveURL(/\/exchange\/tracking/);
    });
  });

  test('A2 · le sponsor dépose une demande NEW_STUDY, la soumet et voit le suivi', async ({ page }) => {
    const portal = need(loadState().portal, 'le compte externe vérifié', `${PRODUCER} (A1)`);
    const title = uniq('Demande étude portail');
    saveState({ portal: { ...portal, requestTitle: title } });

    await test.step('Se connecter au portail', async () => {
      await clearSession(page);
      await page.goto('/exchange/login');
      await page.locator('#email').fill(portal.email);
      await page.locator('#password').fill(portal.password);
      await page.getByRole('button', { name: 'Se connecter' }).click();
      await expect(page).toHaveURL(/\/exchange\/tracking/);
    });

    let requestId = '';
    await test.step('Assistant /exchange/submit : type, protocole, équipe, documents, déclarations', async () => {
      await page.goto('/exchange/submit');
      await page.getByText('Centre de Thérapie Cellulaire (CTC)').click();
      await page.getByText('Nouvelle étude', { exact: true }).click();
      await page.getByRole('button', { name: 'Suivant' }).click();
      await page.locator('#title').fill(title);
      await page.locator('#description').fill('Étude de phase II déposée par le portail externe (recette E2E).');
      await page.getByRole('button', { name: 'Suivant' }).click();
      await page.locator('#principalInvestigator').fill('Dr. Portail');
      await page.locator('#institution').fill('Pharma E2E');
      await page.getByRole('button', { name: 'Suivant' }).click();      // Documents
      await page.getByRole('button', { name: 'Suivant' }).click();      // Déclarations
      await page.getByRole('button', { name: 'Suivant' }).click();      // Récapitulatif
      await expect(page.getByText(title)).toBeVisible();
    });

    await test.step('Soumettre la demande', async () => {
      const created = page.waitForResponse(r => r.request().method() === 'POST' && /\/api\/v1\/exchange\/requests$/.test(r.url()));
      await page.getByRole('button', { name: 'Soumettre la demande' }).click();
      const response = await created;
      expect(response.status(), `Création de la demande : ${await response.text()}`).toBeLessThan(300);
      requestId = ((await response.json()) as { id: string }).id;
      saveState({ portal: { ...portal, requestTitle: title, requestId } });
      await expect(page).toHaveURL(/\/exchange\/tracking/);
    });

    await test.step('Côté API : la demande du sponsor est bien SUBMITTED', async () => {
      const token = (await api().loginExternal(portal.email, portal.password)).accessToken;
      await expect.poll(async () => (await api().externalRequest(token, requestId)).status, { timeout: 15_000 }).toBe('SUBMITTED');
    });

    await test.step('Suivi /exchange/tracking : la demande est listée avec son statut', async () => {
      await page.goto('/exchange/tracking');
      const row = page.getByRole('row', { name: new RegExp(title) });
      await expect(row, 'La demande n\'apparaît pas dans « Mes demandes » (le frontend appelle GET /api/v1/exchange/requests/my, le backend expose GET /api/v1/exchange/requests)').toBeVisible();
      await row.click();
      await expect(page.getByText('Statut actuel')).toBeVisible();
    });
  });

  test('A3 · le personnel traite la demande par l\'API interne (aucun écran) : UNDER_REVIEW puis ACCEPTED', async () => {
    const portal = need(loadState().portal?.requestId ? loadState().portal : undefined, 'la demande du portail', `${PRODUCER} (A2)`);
    const id = portal.requestId!;
    await test.step('CTC_MANAGER retrouve la demande dans GET /api/v1/exchange/internal/requests', async () => {
      const all = await api().internalExchangeRequests('CTC_MANAGER');
      expect(all.map(r => r.id), `La demande ${id} n'est pas dans la liste interne du tenant (rattachement de tenant ?)`).toContain(id);
    });
    await test.step('PATCH …/status → UNDER_REVIEW puis ACCEPTED', async () => {
      expect((await api().setExchangeStatus('CTC_MANAGER', id, 'UNDER_REVIEW')).status).toBe('UNDER_REVIEW');
      expect((await api().setExchangeStatus('CTC_MANAGER', id, 'ACCEPTED')).status).toBe('ACCEPTED');
    });
    await test.step('Le sponsor voit ACCEPTED côté portail (API externe)', async () => {
      const token = (await api().loginExternal(portal.email, portal.password)).accessToken;
      expect((await api().externalRequest(token, id)).status).toBe('ACCEPTED');
    });
  });

  test('A4 · CTC_PM crée l\'étude par l\'écran /studies/new', async ({ page }) => {
    need(loadState().portal?.requestId, 'la demande du portail acceptée', `${PRODUCER} (A3)`);
    await loginAs(page, 'CTC_PM');
    const study = await createStudyViaUi(page, {
      title: uniq('Étude issue du portail'), sponsor: 'Pharma E2E', principalInvestigator: 'Dr. Portail',
    });
    saveState({ portalStudy: study });
    await expect(page.getByText(study.title).first()).toBeVisible();
    await expect(page.getByText(study.number ?? '', { exact: false }).first()).toBeVisible();
  });

  test('A5 · l\'étude est liée à la demande (API interne link-study)', async () => {
    const state = loadState();
    const requestId = need(state.portal?.requestId, 'la demande du portail', `${PRODUCER} (A2)`);
    const study = need(state.portalStudy, 'l\'étude créée par l\'UI', `${PRODUCER} (A4)`);
    const linked = await api().linkExchangeStudy('CTC_MANAGER', requestId, study.id);
    expect(linked.internalStudyId).toBe(study.id);
  });

  test('A6 · CTC_PM soumet l\'étude (statut SUBMITTED) par la fiche étude', async ({ page }) => {
    const study = need(loadState().portalStudy, 'l\'étude issue du portail', `${PRODUCER} (A4)`);
    await loginAs(page, 'CTC_PM');
    await changeStudyStatusViaUi(page, study.id, 'Soumis', 'SUBMITTED', 'Soumission de l\'étude issue du portail');
    saveState({ flowStudy: study });
  });
});
