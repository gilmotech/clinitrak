import { expect, Page, test } from '@playwright/test';
import { api, isoDate } from '../support/api';
import { account } from '../support/env';
import { createStudyViaUi, portalAccount, submitNewStudyRequestViaUi } from '../support/flows';
import { requireEnvironment } from '../support/health';
import { waitForMail } from '../support/mailhog';
import { loadState, need, saveState, uniq } from '../support/state';
import { choose, clearSession, dropdown, fillCalendar, fillNumber, frDate, loginAs, openAs, rowAcrossPages, ph } from '../support/ui';

/**
 * Scénario H — Coordination : CTC_COORDINATOR prend en charge une demande du portail, l'attribue à CE_SECRETARY (accès restreint,
 * lecture et messagerie), puis l'accepte, crée l'étude liée, le contrat financier (activé) et une facture manuelle.
 * Les écrans font le travail ; l'API ne sert qu'à préparer le compte du portail et à vérifier le résultat.
 * Chaque test enregistre ses effets dans `.state/run.json` (clé `coordination`) pour que les suivants continuent en cas d'échec ultérieur.
 */
requireEnvironment({ mail: true });

const PRODUCER = 'tests/08-coordinateur-attribution.spec.ts';
const AMOUNT = 8000;

/** Demande du scénario, ou une erreur qui dit quel test la produit. */
function coordination(producer: string) {
  return need(loadState().coordination, 'la demande du scénario H', `${PRODUCER} (${producer})`);
}

/** Clique une action de traitement puis la confirme dans la boîte `alertdialog`. */
async function processAction(page: Page, label: string): Promise<void> {
  await page.getByRole('button', { name: label, exact: true }).click();
  const confirm = page.getByRole('dialog');
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Confirmer' }).click();
  await expect(confirm).toBeHidden();
}

/** Boutons de traitement que le comité d'éthique restreint ne doit jamais voir sur une demande. */
const PROCESSING_BUTTONS = ['Prendre en charge', 'Accepter', 'Demander des informations', 'Rejeter', 'Attribuer à…', 'Lier à une étude existante'];

test.describe('H — Coordination et attribution d\'une demande d\'échange', () => {
  test('H1 · le demandeur externe soumet une demande NEW_STUDY par le portail', async ({ page }, testInfo) => {
    const portal = await portalAccount(testInfo);
    const title = uniq('Demande coordination');
    const requestId = await submitNewStudyRequestViaUi(page, portal, title);
    saveState({ coordination: { requestId, title } });

    const token = (await api().loginExternal(portal.email, portal.password)).accessToken;
    await expect.poll(async () => (await api().externalRequest(token, requestId)).status, { timeout: 15_000 }).toBe('SUBMITTED');
    await page.goto('/exchange/tracking');
    await expect(page.getByRole('row', { name: new RegExp(title) })).toBeVisible();
  });

  test('H2 · CTC_COORDINATOR prend la demande en charge : elle lui est attribuée (« Propriétaire », « Mes demandes »)', async ({ page }) => {
    const { requestId, title } = coordination('H1');
    const me = await api().session('CTC_COORDINATOR');
    await loginAs(page, 'CTC_COORDINATOR');
    await openAs(page, 'CTC_COORDINATOR', '/exchange-requests');

    await test.step('La demande soumise est dans la liste, sans propriétaire', async () => {
      await page.getByLabel('Recherche').fill(title);
      const row = page.getByRole('row', { name: new RegExp(title) });
      await expect(row).toBeVisible();
      await expect(row.getByRole('cell').nth(5)).toHaveText('—');
      await row.getByRole('link', { name: /^DE-/ }).click();
      await expect(page).toHaveURL(new RegExp(`/exchange-requests/${requestId}$`));
      await expect(page.getByTestId('owner')).toHaveText('Non attribuée');
    });

    await test.step('Prendre en charge : la demande passe en examen et son propriétaire est le coordinateur', async () => {
      await processAction(page, 'Prendre en charge');
      await expect.poll(async () => (await api().internalExchangeRequests('CTC_COORDINATOR')).find(r => r.id === requestId)?.assignedTo, { timeout: 15_000 }).toBe(me.userId);
      const dto = (await api().internalExchangeRequests('CTC_COORDINATOR')).find(r => r.id === requestId)!;
      expect(dto.status).toBe('UNDER_REVIEW');
      expect(dto.assignedToName, 'Nom du propriétaire absent de la demande').toBeTruthy();
      await expect(page.getByTestId('owner')).toHaveText(dto.assignedToName!);
    });

    await test.step('Liste : colonne « Propriétaire » et case « Mes demandes » (les demandes d\'autrui disparaissent)', async () => {
      const others = (await api().internalExchangeRequests('CTC_COORDINATOR')).filter(r => r.assignedTo !== me.userId);
      const mine = (await api().internalExchangeRequests('CTC_COORDINATOR')).find(r => r.id === requestId)!;
      await openAs(page, 'CTC_COORDINATOR', '/exchange-requests');
      await page.getByTestId('mine-filter').getByRole('checkbox').check();
      const row = page.getByRole('row', { name: new RegExp(title) });
      await expect(row).toBeVisible();
      await expect(row.getByRole('cell').nth(5)).toHaveText(mine.assignedToName!);
      for (const other of others.slice(0, 3)) {
        await expect(page.getByRole('row', { name: new RegExp(other.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }),
          `La demande « ${other.title} » (propriétaire : ${other.assignedToName ?? 'aucun'}) apparaît sous « Mes demandes »`).toHaveCount(0);
      }
    });
  });

  test('H3 · CTC_COORDINATOR l\'attribue à CE_SECRETARY par « Attribuer à… » ; un e-mail arrive dans MailHog', async ({ page }) => {
    const state = coordination('H1');
    const secretary = account('CE_SECRETARY');
    const secretaryId = (await api().session('CE_SECRETARY')).userId;
    const assignable = await api().call<{ id: string; displayName: string; role: string }[]>('CTC_COORDINATOR', 'GET', '/api/v1/users/assignable');
    const entry = assignable.find(u => u.id === secretaryId);
    expect(entry, `CE_SECRETARY (${secretaryId}) absent de GET /api/v1/users/assignable`).toBeTruthy();
    const twins = assignable.filter(u => u.displayName === entry!.displayName && u.role === entry!.role).length;
    if (twins > 1) {
      test.info().annotations.push({ type: 'doublons', description: `${twins} comptes « ${entry!.displayName} » : l'option est choisie par identifiant (${secretaryId})` });
    }
    const startedAt = Date.now() - 2_000;

    await loginAs(page, 'CTC_COORDINATOR');
    await openAs(page, 'CTC_COORDINATOR', `/exchange-requests/${state.requestId}`);

    await test.step('Ouvrir « Attribuer à… », filtrer, choisir l\'utilisateur (par identifiant) puis Attribuer', async () => {
      await page.getByRole('button', { name: 'Attribuer à…' }).click();
      await expect(page.getByTestId('assign-panel')).toBeVisible();
      await page.getByTestId('assign-panel').getByRole('combobox').click();
      await page.getByPlaceholder('Filtrer par nom ou rôle…').and(page.locator('input')).fill(entry!.displayName);
      await page.getByRole('option', { name: new RegExp(entry!.displayName) }).first().click();
      await page.getByRole('button', { name: 'Attribuer', exact: true }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Demande attribuée à' })).toContainText(entry!.displayName);
      await expect(page.getByTestId('owner')).toContainText(entry!.displayName);
      await expect(page.getByTestId('forwarded-by'), 'L\'auteur de l\'attribution (le coordinateur) doit être indiqué').toContainText('Transmise par');
    });

    await test.step('Côté API : la demande appartient bien à CE_SECRETARY (identifiant)', async () => {
      const dto = (await api().internalExchangeRequests('CTC_COORDINATOR')).find(r => r.id === state.requestId)!;
      expect(dto.assignedTo).toBe(secretaryId);
      saveState({ coordination: { ...state, assigneeId: secretaryId } });
    });

    await test.step('Un e-mail d\'attribution, postérieur au déclenchement, arrive pour CE_SECRETARY', async () => {
      const mail = await waitForMail({ to: secretary.email, subjectContains: 'attribuée', after: startedAt }, 30_000);
      expect(mail, `Aucun courriel « demande attribuée » pour ${secretary.email} dans MailHog après ${new Date(startedAt).toISOString()}`).not.toBeNull();
      expect(mail!.body, 'Le courriel ne renvoie pas à la demande attribuée').toContain(state.requestId);
    });
  });

  test('H4 · CE_SECRETARY voit la demande en lecture seule, écrit dans la messagerie, ne voit pas les autres', async ({ page }) => {
    const state = coordination('H1');
    const assigneeId = need(state.assigneeId, 'l\'attribution à CE_SECRETARY', `${PRODUCER} (H3)`);
    await loginAs(page, 'CE_SECRETARY');
    await openAs(page, 'CE_SECRETARY', '/exchange-requests');

    await test.step('La demande attribuée est dans la liste', async () => {
      await page.getByLabel('Recherche').fill(state.title);
      await expect(page.getByRole('row', { name: new RegExp(state.title) })).toBeVisible();
    });

    await test.step('Une demande du CTC qui ne lui est pas attribuée est invisible (liste, détail, API)', async () => {
      // Depuis les entités configurables, CE_SECRETARY voit aussi la file de sa propre destination (comité d'éthique, scénario J) :
      // l'invisibilité porte sur les demandes des autres destinations qui ne lui sont pas attribuées.
      const other = (await api().internalExchangeRequests('CTC_COORDINATOR')).find(r => r.assignedTo !== assigneeId && r.destination !== 'ETHICS_COMMITTEE');
      if (!other) {
        test.info().annotations.push({ type: 'limite', description: 'Aucune autre demande dans l\'environnement : invisibilité non vérifiée' });
        return;
      }
      const visible = await api().internalExchangeRequests('CE_SECRETARY');
      expect(visible.every(r => r.assignedTo === assigneeId || r.destination === 'ETHICS_COMMITTEE'),
        'La liste de CE_SECRETARY contient des demandes d\'autrui hors de la file du comité d\'éthique').toBe(true);
      expect(visible.find(r => r.id === other.id)).toBeUndefined();
      await page.getByLabel('Recherche').fill(other.title);
      await expect(page.getByRole('row', { name: new RegExp(other.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) })).toHaveCount(0);
      await api().call('CE_SECRETARY', 'GET', `/api/v1/exchange/internal/requests/${other.id}/messages`, { expect: [404] });
      await page.goto(`/exchange-requests/${other.id}`);
      await expect(page.getByRole('heading', { name: other.title })).toHaveCount(0);
    });

    await test.step('Détail : lecture seule, aucun bouton de traitement ni de liaison d\'étude', async () => {
      await page.goto(`/exchange-requests/${state.requestId}`);
      await expect(page.getByRole('heading', { name: state.title })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Messagerie' })).toBeVisible();
      for (const label of PROCESSING_BUTTONS) {
        await expect(page.getByRole('button', { name: label }), `Le bouton « ${label} » est visible pour CE_SECRETARY`).toHaveCount(0);
      }
      await expect(page.getByRole('link', { name: "Créer l'étude" })).toHaveCount(0);
    });

    await test.step('Elle écrit au demandeur dans la messagerie', async () => {
      await page.getByLabel('Votre message').fill('Bonjour, le secrétariat du comité suit votre demande (recette E2E).');
      await page.getByRole('button', { name: 'Envoyer' }).click();
      await expect(page.getByTestId('messages')).toContainText('le secrétariat du comité suit votre demande');
    });
  });

  test('H5 · le demandeur externe voit « Votre interlocuteur : <nom> » dans le suivi', async ({ page }) => {
    const state = coordination('H1');
    const portal = need(loadState().portal, 'le compte externe', 'tests/02-demande-etude-portail.spec.ts (A1) ou ' + PRODUCER + ' (H1)');
    need(state.assigneeId, 'l\'attribution à CE_SECRETARY', `${PRODUCER} (H3)`);
    const token = (await api().loginExternal(portal.email, portal.password)).accessToken;
    const name = (await api().externalRequest(token, state.requestId)).assignedToName;
    expect(name, 'La demande vue par le demandeur n\'expose pas le nom de l\'interlocuteur').toBeTruthy();

    await clearSession(page);
    await page.goto('/exchange/login');
    await page.getByLabel('Email').fill(portal.email);
    await page.getByRole('textbox', { name: 'Mot de passe' }).fill(portal.password);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page).toHaveURL(/\/exchange\/tracking/);
    await page.getByRole('row', { name: new RegExp(state.title) }).click();
    await expect(page.getByTestId('contact')).toContainText(`Votre interlocuteur : ${name}`);
  });

  test('H6 · CTC_COORDINATOR accepte la demande et crée l\'étude liée (/studies/new?fromRequest)', async ({ page }) => {
    const state = coordination('H1');
    need(state.assigneeId, 'l\'attribution à CE_SECRETARY', `${PRODUCER} (H3)`);
    await loginAs(page, 'CTC_COORDINATOR');
    await openAs(page, 'CTC_COORDINATOR', `/exchange-requests/${state.requestId}`);
    await processAction(page, 'Accepter');
    await expect.poll(async () => (await api().internalExchangeRequests('CTC_COORDINATOR')).find(r => r.id === state.requestId)?.status, { timeout: 15_000 }).toBe('ACCEPTED');

    const study = await createStudyViaUi(page, { title: state.title, sponsor: 'Pharma E2E', principalInvestigator: 'Dr. Portail', fromRequestId: state.requestId });
    saveState({ coordination: { ...loadState().coordination!, study } });
    expect.soft(study.linkedToRequest, 'La liaison automatique après création a échoué pour CTC_COORDINATOR (l\'écran est resté sur la fiche de l\'étude)').toBe(true);
    const linked = (await api().internalExchangeRequests('CTC_COORDINATOR')).find(r => r.id === state.requestId);
    expect(linked?.internalStudyId).toBe(study.id);
  });

  test('H7 · CTC_COORDINATOR crée le contrat financier, saisit son plan et l\'active par « Activer »', async ({ page }) => {
    const state = coordination('H1');
    const study = need(state.study, 'l\'étude liée', `${PRODUCER} (H6)`);
    const customer = uniq('Client coordination');
    await loginAs(page, 'CTC_COORDINATOR');
    await openAs(page, 'CTC_COORDINATOR', '/ctc/financials');
    await expect(page.getByRole('heading', { name: 'Contrats financiers' })).toBeVisible();

    await test.step('Nouveau contrat : étude, type, date, montant', async () => {
      await page.getByRole('button', { name: 'Nouveau contrat' }).click();
      const dialog = page.getByRole('dialog', { name: 'Nouveau contrat financier' });
      await expect(dialog).toBeVisible();
      await ph(dialog, "UUID de l'étude").fill(study.id);
      await choose(page, dropdown(dialog, 0), 'Convention');
      await fillCalendar(dialog.locator('gds-date-picker'), frDate());
      await fillNumber(dialog.locator('gds-input-number'), String(AMOUNT));
      await ph(dialog, 'Ex : 30 jours fin de mois').fill('30 jours fin de mois');
      await dialog.getByRole('button', { name: 'Créer le contrat' }).click();
      await expect(dialog).toBeHidden();
      const contract = (await api().contracts('CTC_COORDINATOR')).find(c => c.studyId === study.id);
      expect(contract, `Contrat de l'étude ${study.id} introuvable côté API`).toBeTruthy();
      expect(contract!.status).toBe('DRAFT');
      saveState({ coordination: { ...loadState().coordination!, contractId: contract!.id } });
    });

    await test.step('Plan de facturation : client, TVA, deux échéances dont la somme égale le montant', async () => {
      const row = await rowAcrossPages(page, study.id.slice(0, 8));
      await expect(row).toContainText('Brouillon');
      await row.getByRole('button', { name: 'Plan' }).click();
      const dialog = page.getByRole('dialog', { name: 'Plan de facturation' });
      await expect(dialog).toBeVisible();
      await dialog.locator('label', { hasText: 'Client à facturer' }).locator('xpath=following-sibling::input').fill(customer);
      await dialog.locator('label', { hasText: 'TVA (%)' }).locator('xpath=following-sibling::input').fill('21');
      // La première échéance est préremplie avec le montant du contrat après l'ouverture : attendre cette valeur avant de la remplacer.
      await expect(dialog.locator('input[type="number"][step="0.01"]').first()).toHaveValue(String(AMOUNT));
      await ph(dialog, 'Libellé').first().fill('Acompte E2E');
      await dialog.locator('input[type="date"]').first().fill(isoDate(-1));
      await dialog.locator('input[type="number"][step="0.01"]').first().fill('5000');
      await dialog.getByRole('button', { name: 'Ajouter une échéance' }).click();
      await ph(dialog, 'Libellé').nth(1).fill('Solde E2E');
      await dialog.locator('input[type="date"]').nth(1).fill(isoDate(30));
      await dialog.locator('input[type="number"][step="0.01"]').nth(1).fill('3000');
      await expect(dialog.getByText('Somme conforme')).toBeVisible();
      await dialog.getByRole('button', { name: 'Enregistrer le plan' }).click();
      await expect(dialog).toBeHidden();
      await expect(row).toContainText('2 échéance(s)');
    });

    await test.step('« Activer » avec confirmation : le contrat est Actif', async () => {
      const row = await rowAcrossPages(page, study.id.slice(0, 8));
      await row.getByRole('button', { name: 'Activer' }).click();
      const dialog = page.getByRole('dialog', { name: 'Activer le contrat' });
      await dialog.getByRole('button', { name: /Confirmer l.activation/ }).click();
      await expect(dialog).toBeHidden();
      await expect(await rowAcrossPages(page, study.id.slice(0, 8))).toContainText('Actif');
      const contract = (await api().contracts('CTC_COORDINATOR')).find(c => c.studyId === study.id)!;
      expect(contract.status).toBe('ACTIVE');
    });
  });

  test('H8 · CTC_COORDINATOR crée une facture manuelle par /billing/new', async ({ page }) => {
    const state = coordination('H1');
    need(state.contractId, 'le contrat actif', `${PRODUCER} (H7)`);
    const customer = uniq('Client manuel coordination');
    await loginAs(page, 'CTC_COORDINATOR');
    await openAs(page, 'CTC_COORDINATOR', '/billing/new');
    await expect(page.getByRole('heading', { name: 'Nouvelle facture' })).toBeVisible();

    await page.locator('input[formcontrolname="customerName"]').fill(customer);
    await page.locator('input[formcontrolname="description"]').first().fill('Prestation manuelle E2E (coordination)');
    await fillNumber(page.locator('p-inputnumber[formcontrolname="quantity"]').first(), '2');
    await fillNumber(page.locator('p-inputnumber[formcontrolname="unitPrice"]').first(), '100');
    await fillNumber(page.locator('p-inputnumber[formcontrolname="vatRate"]').first(), '21');
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();

    await expect(page).toHaveURL(/\/billing\/[0-9a-f-]{36}$/);
    const id = page.url().split('/').pop()!;
    const draft = await api().invoice('CTC_COORDINATOR', id);
    expect(draft.customerName).toBe(customer);
    expect(draft.status).toBe('DRAFT');
    expect(draft.totalExclVat).toBe(200);
    expect(draft.totalInclVat).toBe(242);
    saveState({ coordination: { ...loadState().coordination!, invoiceId: id } });
  });

  test('H9 · API : CTC_COORDINATOR ne peut pas supprimer un contrat (403) ; CE_SECRETARY ne change pas le statut d\'une demande (403)', async () => {
    const state = coordination('H1');
    const contractId = need(state.contractId, 'le contrat', `${PRODUCER} (H7)`);

    await test.step('DELETE /api/v1/ctc/financial-contracts/{id} par CTC_COORDINATOR -> 403, le contrat existe toujours', async () => {
      await api().call('CTC_COORDINATOR', 'DELETE', `/api/v1/ctc/financial-contracts/${contractId}`, { expect: [403] });
      expect((await api().contracts('CTC_COORDINATOR')).some(c => c.id === contractId), 'Le contrat a disparu malgré le 403').toBe(true);
    });

    await test.step('PATCH .../internal/requests/{id}/status par CE_SECRETARY -> 403, le statut est inchangé', async () => {
      const before = (await api().internalExchangeRequests('CTC_COORDINATOR')).find(r => r.id === state.requestId)!.status;
      await api().call('CE_SECRETARY', 'PATCH', `/api/v1/exchange/internal/requests/${state.requestId}/status`, { data: { status: 'REJECTED' }, expect: [403] });
      expect((await api().internalExchangeRequests('CTC_COORDINATOR')).find(r => r.id === state.requestId)!.status).toBe(before);
    });
  });
});
