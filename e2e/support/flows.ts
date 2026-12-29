import { expect, Page } from '@playwright/test';
import { api, isoDate } from './api';
import { StudyRef } from './state';
import { choose, clearSession, dropdown, fillCalendar, frDate, idFromUrl } from './ui';

/** Données saisies dans le formulaire de création d'étude. */
export interface StudyInput {
  title: string;
  sponsor: string;
  principalInvestigator: string;
  /** Valeurs de champs configurables (clé -> texte), saisies à l'étape « Détails scientifiques ». */
  customValues?: Record<string, string>;
  /** Demande d'échange d'origine : ouvre `/studies/new?fromRequest=<id>` (liaison automatique après création). */
  fromRequestId?: string;
}

/** Étude créée par l'écran, avec le résultat de la liaison automatique quand elle vient d'une demande d'échange. */
export interface CreatedStudy extends StudyRef {
  /** Vrai si, après création, l'écran est revenu sur la demande d'échange (liaison réussie). */
  linkedToRequest?: boolean;
}

/**
 * Crée une étude par le formulaire en 3 étapes de `/studies/new` (rôle CTC_PM) et retourne sa référence.
 * La page doit déjà être connectée.
 */
export async function createStudyViaUi(page: Page, input: StudyInput): Promise<CreatedStudy> {
  await page.goto(input.fromRequestId ? `/studies/new?fromRequest=${input.fromRequestId}` : '/studies/new');
  await expect(page.getByRole('heading', { name: 'Nouvelle étude clinique' })).toBeVisible();
  if (input.fromRequestId) {
    await expect(page.getByTestId('from-request'), 'Bannière « Étude créée à partir de la demande d\'échange » absente').toBeVisible();
  }

  // Étape 1 — Identification (les libellés ne sont pas reliés aux champs : placeholders et ordre des listes)
  await page.getByLabel('Titre complet').fill(input.title);
  await choose(page, dropdown(page, 0), 'Interventionnelle');
  await choose(page, dropdown(page, 1), 'Commercial');
  await page.getByRole('button', { name: 'Suivant' }).click();

  // Étape 2 — Détails scientifiques
  await page.getByLabel('Sponsor', { exact: true }).fill(input.sponsor);
  await page.getByLabel('Investigateur principal').fill(input.principalInvestigator);
  for (const [key, value] of Object.entries(input.customValues ?? {})) {
    await page.locator(`#cf-${key}`).fill(value);
  }
  await page.getByRole('button', { name: 'Suivant' }).click();

  // Étape 3 — Confirmation
  await expect(page.getByText(input.title).first()).toBeVisible();
  await page.getByRole('button', { name: "Créer l'étude" }).click();
  if (input.fromRequestId) {
    // Succès de la liaison : retour sur la demande ; échec : fiche de l'étude avec un avertissement.
    await expect(page).toHaveURL(/\/(exchange-requests|studies)\/[0-9a-f-]{36}$/);
    if (page.url().includes('/exchange-requests/')) {
      const linked = (await api().internalExchangeRequests('CTC_MANAGER')).find(r => r.id === input.fromRequestId);
      const id = linked?.internalStudyId ?? '';
      expect(id, `La demande ${input.fromRequestId} n'a pas d'étude liée après le retour sur son écran`).not.toBe('');
      const study = await api().getStudy('CTC_PM', id);
      return { id, number: study.studyNumber, title: input.title, linkedToRequest: true };
    }
  } else {
    await expect(page).toHaveURL(/\/studies\/[0-9a-f-]{36}$/);
  }
  const id = idFromUrl(page);
  const study = await api().getStudy('CTC_PM', id);
  return { id, number: study.studyNumber, title: input.title, linkedToRequest: false };
}

/**
 * Change le statut d'une étude par la fiche (`Modifier le statut`) et vérifie le résultat côté API.
 *
 * @param targetLabel libellé de l'option (Soumis, Approuvé, En cours...)
 * @param expected code du statut attendu en retour
 */
export async function changeStudyStatusViaUi(page: Page, studyId: string, targetLabel: string, expected: string, comment = 'Recette E2E'): Promise<void> {
  await page.goto(`/studies/${studyId}`);
  await page.getByRole('button', { name: 'Modifier le statut' }).click();
  const dialog = page.getByRole('dialog', { name: "Modifier le statut de l'étude" });
  await expect(dialog).toBeVisible();
  await choose(page, dialog.locator('gds-select'), targetLabel);
  await fillCalendar(dialog.locator('gds-date-picker'), frDate());
  await dialog.getByLabel('Commentaire').fill(comment);
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Statut mis à jour.')).toBeVisible();
  const study = await api().getStudy('CTC_PM', studyId);
  expect(study.currentStatus, `Statut de l'étude ${studyId} après « ${targetLabel} »`).toBe(expected);
}

/**
 * Prépare par l'API une étude au statut demandé quand le scénario précédent n'a pas laissé de donnée
 * (permet de relancer un fichier seul). Retourne la référence de l'étude.
 */
export async function arrangeStudyViaApi(title: string, finalStatus: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'ONGOING'): Promise<StudyRef> {
  const study = await api().createStudy('CTC_PM', {
    title, studyType: 'INTERVENTIONAL', sponsorType: 'COMMERCIAL', sponsor: 'Sponsor E2E',
    principalInvestigator: 'Dr. E2E', phase: 'PHASE_2', isSponsorCusl: false,
  });
  const path = ['SUBMITTED', 'APPROVED', 'ONGOING'];
  for (const status of path.slice(0, path.indexOf(finalStatus) + 1)) {
    await api().setStudyStatus('CTC_PM', study.id, status, 'Préparation E2E');
  }
  return { id: study.id, number: study.studyNumber, title };
}

/**
 * Étude de départ de la suite du flux (comité, contrat, pharmacie). Prend celle des scénarios A ou B ;
 * à défaut (fichier lancé seul), en prépare une par l'API et le signale dans le rapport.
 */
export async function flowStudy(info: { annotations: { type: string; description?: string }[] }, status: 'SUBMITTED' | 'APPROVED' | 'ONGOING'): Promise<StudyRef> {
  const { loadState, saveState, uniq } = await import('./state');
  const existing = loadState().flowStudy;
  if (existing) {
    return existing;
  }
  const arranged = await arrangeStudyViaApi(uniq('Étude préparée par API'), status);
  info.annotations.push({ type: 'préparation', description: `Aucune étude des scénarios A/B : étude ${arranged.id} préparée par l'API (statut ${status})` });
  saveState({ flowStudy: arranged });
  return arranged;
}

/**
 * Contrat financier actif avec plan de deux échéances (une échue hier, une dans 30 jours) pour la facturation.
 * Prend celui du scénario C2 ; à défaut le prépare par l'API et le signale dans le rapport.
 */
export async function activeContract(info: { annotations: { type: string; description?: string }[] }) {
  const { loadState, saveState, uniq } = await import('./state');
  const existing = loadState().contract;
  if (existing) {
    return existing;
  }
  const study = await flowStudy(info, 'ONGOING');
  const customer = uniq('Sponsor facturé');
  const created = await api().createContract('CTC_MANAGER', {
    studyId: study.id, contractType: 'CONVENTION', contractDate: isoDate(-1), amount: 10000, currency: 'EUR',
  });
  await api().setBillingPlan('CTC_MANAGER', created.id, {
    customerName: customer, vatRate: 21,
    installments: [
      { label: 'Acompte E2E', dueDate: isoDate(-1), amount: 6000 },
      { label: 'Solde E2E', dueDate: isoDate(30), amount: 4000 },
    ],
  });
  await api().setContractStatus('CTC_MANAGER', created.id, 'ACTIVE');
  info.annotations.push({ type: 'préparation', description: `Aucun contrat du scénario C2 : contrat ${created.id} préparé par l'API` });
  const contract = { id: created.id, studyId: study.id, customer, amount: 10000 };
  saveState({ contract });
  return contract;
}

/** Compte du portail externe (vérifié) pour les scénarios qui déposent une demande. */
export interface PortalAccount { email: string; password: string }

/**
 * Compte externe vérifié : celui du scénario A ; à défaut (fichier lancé seul), il est créé par l'API, vérifié par le
 * lien du courriel (MailHog) et signalé dans le rapport.
 */
export async function portalAccount(info: { annotations: { type: string; description?: string }[] }): Promise<PortalAccount> {
  const { loadState, runId, saveState } = await import('./state');
  const { verificationToken, waitForMail } = await import('./mailhog');
  const existing = loadState().portal;
  if (existing) {
    return existing;
  }
  const portal = { email: `sponsor.${runId()}@e2e.clinitrak.local`, password: `Sp0ns0r!${runId()}` };
  await api().registerExternal({ email: portal.email, password: portal.password, firstName: 'Sophie', lastName: `Sponsor ${runId()}`, organization: 'Pharma E2E', role: 'COMPANY' });
  const mail = await waitForMail({ to: portal.email }, 30_000);
  const token = mail ? verificationToken(mail) : null;
  expect(token, `Aucun courriel de vérification pour ${portal.email} dans MailHog (compte externe préparé par l'API)`).not.toBeNull();
  await api().verifyExternal(token!);
  info.annotations.push({ type: 'préparation', description: `Aucun compte du scénario A : compte externe ${portal.email} préparé par l'API` });
  saveState({ portal });
  return portal;
}

/** Options de dépôt d'une demande par l'assistant du portail. */
export interface PortalRequestOptions {
  /** Libellé affiché de l'« Entité à contacter » (défaut : le CTC). */
  destinationLabel?: string;
  /** Libellé du type de demande (défaut : « Nouvelle étude »). */
  typeLabel?: string;
}

/** Libellé du CTC dans l'assistant du portail. */
export const CTC_DESTINATION_LABEL = 'Centre de recherche clinique (CTC)';

/** Ouvre la session du portail externe par le formulaire `/exchange/login`. */
export async function loginPortal(page: Page, portal: PortalAccount): Promise<void> {
  await clearSession(page);
  await page.goto('/exchange/login');
  await page.getByLabel('Email').fill(portal.email);
  await page.getByRole('textbox', { name: 'Mot de passe' }).fill(portal.password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/exchange\/tracking/);
}

/**
 * Dépose et soumet une demande par l'assistant `/exchange/submit` avec le compte externe donné : choix de l'« Entité à contacter »
 * par l'écran, puis retourne l'identifiant de la demande (lu dans la réponse de la création). La page est connectée et laissée sur le suivi.
 */
export async function submitRequestViaUi(page: Page, portal: PortalAccount, title: string, options: PortalRequestOptions = {}): Promise<string> {
  await loginPortal(page, portal);

  await page.goto('/exchange/submit');
  await page.getByTestId('destinations').getByText(options.destinationLabel ?? CTC_DESTINATION_LABEL, { exact: true }).click();
  await page.getByText(options.typeLabel ?? 'Nouvelle étude', { exact: true }).click();
  await page.getByRole('button', { name: 'Suivant' }).click();
  await page.getByLabel("Titre de l'étude").fill(title);
  await page.getByLabel('Description').fill('Demande déposée par le portail externe (recette E2E).');
  await page.getByRole('button', { name: 'Suivant' }).click();
  await page.getByLabel('Investigateur principal').fill('Dr. Portail');
  await page.getByLabel(/Institution/).fill('Pharma E2E');
  await page.getByRole('button', { name: 'Suivant' }).click();      // Documents
  await page.getByRole('button', { name: 'Suivant' }).click();      // Déclarations
  await page.getByRole('button', { name: 'Suivant' }).click();      // Récapitulatif
  await expect(page.getByText(title)).toBeVisible();
  const created = page.waitForResponse(r => r.request().method() === 'POST' && /\/api\/v1\/exchange\/requests$/.test(r.url()));
  await page.getByRole('button', { name: 'Soumettre la demande' }).click();
  const response = await created;
  expect(response.status(), `Création de la demande : ${await response.text()}`).toBeLessThan(300);
  const id = ((await response.json()) as { id: string }).id;
  await expect(page).toHaveURL(/\/exchange\/tracking/);
  return id;
}

/** Dépose et soumet une demande NEW_STUDY adressée au CTC (voir {@link submitRequestViaUi}). */
export async function submitNewStudyRequestViaUi(page: Page, portal: PortalAccount, title: string): Promise<string> {
  return submitRequestViaUi(page, portal, title);
}
