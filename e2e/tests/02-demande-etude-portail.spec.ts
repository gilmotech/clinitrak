import { execSync } from 'child_process';
import { expect, Page, test } from '@playwright/test';
import { api } from '../support/api';
import { env } from '../support/env';
import { changeStudyStatusViaUi, createStudyViaUi, CTC_DESTINATION_LABEL } from '../support/flows';
import { requireEnvironment } from '../support/health';
import { verificationToken, waitForMail } from '../support/mailhog';
import { loadState, need, runId, saveState, uniq } from '../support/state';
import { choose, clearSession, loginAs, openAs } from '../support/ui';

/**
 * Scénario A — Demande d'étude par le portail externe, puis création de l'étude et soumission.
 * (Étape 2A de docs/RECETTE-FLUX.md.) Le personnel (CTC_MANAGER) traite la demande par l'écran /exchange-requests ;
 * l'API n'est utilisée que pour vérifier l'état obtenu.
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
      await page.getByLabel('Prénom').fill('Sophie');
      await page.getByRole('textbox', { name: /\bNom\b/ }).fill(`Sponsor ${runId()}`);
      await page.getByLabel('Email').fill(portal.email);
      await page.getByLabel('Organisation').fill('Pharma E2E');
      await choose(page, page.locator('gds-select'), 'Firme pharmaceutique');
      await page.getByRole('textbox', { name: 'Mot de passe' }).fill(portal.password);
      await page.getByRole('textbox', { name: 'Mot de passe' }).press('Tab');   // referme la jauge de robustesse PrimeNG qui recouvre le bouton
      await page.getByRole('button', { name: 'Créer mon compte' }).click();
      await expect(page.getByTestId('register-done')).toContainText('Un e-mail de vérification vous a été envoyé');
    });

    await test.step('Lire le courriel de vérification dans MailHog et ouvrir le lien /exchange/verify', async () => {
      const mail = await waitForMail({ to: portal.email }, 30_000);
      if (mail) {
        const token = verificationToken(mail);
        expect(token, `Aucun jeton de vérification dans le courriel « ${mail.subject} » :\n${mail.body.slice(0, 800)}`).not.toBeNull();
        await page.goto(`/exchange/verify?token=${token}`);
        await expect(page.getByTestId('verify-success')).toHaveText(/Adresse e-mail vérifiée/);
      } else if (env.verifyCommand) {
        // Repli documenté : le courriel n'est pas arrivé, la vérification est forcée en base.
        test.info().annotations.push({ type: 'dérogation', description: 'Aucun courriel de vérification reçu ; vérification forcée par E2E_VERIFY_COMMAND' });
        execSync(env.verifyCommand.replace('{email}', portal.email), { stdio: 'inherit' });
      } else {
        throw new Error(
          `Aucun courriel de vérification pour ${portal.email} dans MailHog (${env.mailhogUrl}) après 30 s. ` +
          `Vérifiez exchange-service (hôte SMTP, URL du portail) ; repli possible : E2E_VERIFY_COMMAND (voir README).`);
      }
    });

    await test.step('Connexion sur /exchange/login', async () => {
      await page.goto('/exchange/login');
      await page.getByLabel('Email').fill(portal.email);
      await page.getByRole('textbox', { name: 'Mot de passe' }).fill(portal.password);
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
      await page.getByLabel('Email').fill(portal.email);
      await page.getByRole('textbox', { name: 'Mot de passe' }).fill(portal.password);
      await page.getByRole('button', { name: 'Se connecter' }).click();
      await expect(page).toHaveURL(/\/exchange\/tracking/);
    });

    let requestId = '';
    await test.step('Assistant /exchange/submit : type, protocole, équipe, documents, déclarations', async () => {
      await page.goto('/exchange/submit');
      await page.getByTestId('destinations').getByText(CTC_DESTINATION_LABEL, { exact: true }).click();
      await page.getByText('Nouvelle étude', { exact: true }).click();
      await page.getByRole('button', { name: 'Suivant' }).click();
      await page.getByLabel("Titre de l'étude").fill(title);
      await page.getByLabel('Description').fill('Étude de phase II déposée par le portail externe (recette E2E).');
      await page.getByRole('button', { name: 'Suivant' }).click();
      await page.getByLabel('Investigateur principal').fill('Dr. Portail');
      await page.getByLabel(/Institution/).fill('Pharma E2E');
      await page.getByRole('button', { name: 'Suivant' }).click();      // Documents
      // L'envoi des pièces jointes n'existe pas encore côté serveur : l'assistant doit le dire clairement
      await expect(page.getByRole('heading', { name: /Étape 4/ })).toBeVisible();
      await expect(page.getByTestId('documents-not-sent')).toContainText('ne seront pas joints');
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
      await expect(page.getByTestId('tracking-error'), 'Le suivi affiche une erreur de chargement').toHaveCount(0);
      const row = page.getByRole('row', { name: new RegExp(title) });
      await expect(row, 'La demande n\'apparaît pas dans la liste du suivi').toBeVisible();
      await row.click();
      await expect(page.getByText('Statut actuel')).toBeVisible();
    });
  });

  test('A3 · CTC_MANAGER traite la demande par l\'écran /exchange-requests : prise en charge, message, acceptation', async ({ page }) => {
    const portal = need(loadState().portal?.requestId ? loadState().portal : undefined, 'la demande du portail', `${PRODUCER} (A2)`);
    const id = portal.requestId!;
    const title = portal.requestTitle!;

    await test.step('La liste du personnel montre la demande soumise et le compteur « À traiter »', async () => {
      await loginAs(page, 'CTC_MANAGER');
      await openAs(page, 'CTC_MANAGER', '/exchange-requests');
      await expect(page.getByRole('heading', { name: "Demandes d'échange" })).toBeVisible();
      await page.getByLabel('Recherche').fill(title);
      await expect(page.getByRole('row', { name: new RegExp(title) })).toBeVisible();
      expect(Number(await page.getByTestId('to-process-count').innerText())).toBeGreaterThanOrEqual(1);
    });

    await test.step('Ouvrir le détail depuis la référence', async () => {
      await page.getByRole('row', { name: new RegExp(title) }).getByRole('link', { name: /^DE-/ }).click();
      await expect(page).toHaveURL(new RegExp(`/exchange-requests/${id}$`));
      await expect(page.getByRole('heading', { name: title })).toBeVisible();
    });

    await test.step('Prendre en charge (SUBMITTED vers UNDER_REVIEW)', async () => {
      await processAction(page, 'Prendre en charge');
      await expect.poll(async () => (await api().internalExchangeRequests('CTC_MANAGER')).find(r => r.id === id)?.status, { timeout: 15_000 }).toBe('UNDER_REVIEW');
    });

    await test.step('Écrire au demandeur dans la messagerie', async () => {
      await page.getByLabel('Votre message').fill('Bonjour, votre demande est prise en charge (recette E2E).');
      await page.getByRole('button', { name: 'Envoyer' }).click();
      await expect(page.getByTestId('messages')).toContainText('votre demande est prise en charge');
    });

    await test.step('Accepter (UNDER_REVIEW vers ACCEPTED)', async () => {
      await processAction(page, 'Accepter');
      await expect.poll(async () => (await api().internalExchangeRequests('CTC_MANAGER')).find(r => r.id === id)?.status, { timeout: 15_000 }).toBe('ACCEPTED');
      await expect(page.getByRole('region', { name: 'Étude liée' })).toBeVisible();
    });

    await test.step('Le sponsor voit ACCEPTED côté portail (API externe)', async () => {
      const token = (await api().loginExternal(portal.email, portal.password)).accessToken;
      expect((await api().externalRequest(token, id)).status).toBe('ACCEPTED');
    });
  });

  test('A4 · CTC_MANAGER crée l\'étude depuis la demande (/studies/new?fromRequest) : liaison automatique', async ({ page }) => {
    const portal = need(loadState().portal?.requestId ? loadState().portal : undefined, 'la demande du portail acceptée', `${PRODUCER} (A3)`);
    await loginAs(page, 'CTC_MANAGER');
    const study = await createStudyViaUi(page, {
      title: portal.requestTitle!, sponsor: 'Pharma E2E', principalInvestigator: 'Dr. Portail', fromRequestId: portal.requestId!,
    });
    saveState({ portalStudy: study });
    expect.soft(study.linkedToRequest, 'La liaison automatique après création a échoué : l\'écran est resté sur la fiche de l\'étude (avertissement « la demande n\'a pas pu y être liée »). ' +
      'Vérifier PATCH /exchange/internal/requests/{id}/link-study pour CTC_MANAGER ; A5 lie alors à la main.').toBe(true);
  });

  test('A5 · la demande est liée à l\'étude et l\'écran rappelle l\'étape suivante', async ({ page }) => {
    const state = loadState();
    const requestId = need(state.portal?.requestId, 'la demande du portail', `${PRODUCER} (A2)`);
    const study = need(state.portalStudy, 'l\'étude créée par l\'UI', `${PRODUCER} (A4)`);
    await loginAs(page, 'CTC_MANAGER');

    await test.step('Si la liaison automatique n\'a pas eu lieu : « Lier à une étude existante » par CTC_MANAGER', async () => {
      const current = (await api().internalExchangeRequests('CTC_MANAGER')).find(r => r.id === requestId);
      if (current?.internalStudyId === study.id) {
        return;
      }
      test.info().annotations.push({ type: 'repli', description: 'Liaison automatique absente (échec signalé en A4) : liaison manuelle par l\'écran de la demande' });
      await openAs(page, 'CTC_MANAGER', `/exchange-requests/${requestId}`);
      await page.getByRole('button', { name: 'Lier à une étude existante' }).click();
      await page.locator('#xr-study-q').fill(study.title);
      await page.getByRole('button', { name: 'Rechercher' }).click();
      await page.getByRole('listitem').filter({ hasText: study.title }).getByRole('button', { name: 'Lier cette étude' }).click();
    });

    await test.step('Le détail de la demande montre l\'étude liée et « Étape suivante : soumettre l\'étude »', async () => {
      await openAs(page, 'CTC_MANAGER', `/exchange-requests/${requestId}`);
      await expect(page.getByTestId('next-step')).toContainText("Étape suivante : soumettre l'étude");
      await expect(page.getByRole('link', { name: "Voir la fiche de l'étude" })).toHaveAttribute('href', new RegExp(study.id));
    });

    await test.step('Côté API : la demande porte bien l\'identifiant de l\'étude', async () => {
      const linked = (await api().internalExchangeRequests('CTC_MANAGER')).find(r => r.id === requestId);
      expect(linked?.internalStudyId).toBe(study.id);
    });
  });

  test('A6 · CTC_MANAGER soumet l\'étude (statut SUBMITTED) par la fiche étude', async ({ page }) => {
    const study = need(loadState().portalStudy, 'l\'étude issue du portail', `${PRODUCER} (A4)`);
    await loginAs(page, 'CTC_MANAGER');
    await changeStudyStatusViaUi(page, study.id, 'Soumis', 'SUBMITTED', 'Soumission de l\'étude issue du portail');
    saveState({ flowStudy: study });
  });
});

/**
 * Clique une action de traitement (Prendre en charge, Accepter...) puis la confirme dans la boîte `alertdialog`.
 */
async function processAction(page: Page, label: string, text?: string): Promise<void> {
  await page.getByRole('button', { name: label, exact: true }).click();
  const confirm = page.getByRole('dialog');
  await expect(confirm).toBeVisible();
  if (text) {
    await page.getByRole('dialog').getByRole('textbox').fill(text);
  }
  await confirm.getByRole('button', { name: 'Confirmer' }).click();
  await expect(confirm).toBeHidden();
}
