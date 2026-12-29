import { expect, Page, test } from '@playwright/test';
import { api } from '../support/api';
import { createStudyViaUi } from '../support/flows';
import { requireEnvironment } from '../support/health';
import { fieldKey, loadState, need, saveState, uniq } from '../support/state';
import { choose, dropdown, loginAs, openAs } from '../support/ui';

/**
 * Scénario D — Champs personnalisés (ADMIN_TENANT).
 * Étape 1 de docs/RECETTE-FLUX.md : un champ texte pour STUDY, un champ imprimable pour INVOICE, un champ sensible
 * pour STUDY ; les valeurs sont saisies puis visibles ; un champ sensible reste invisible d'un rôle non autorisé.
 * Ce fichier tourne en premier : les scénarios suivants réutilisent ces champs.
 */
requireEnvironment();

const FIELDS_ROUTE = '/admin/personalization/fields';

/** Ouvre l'écran des champs, choisit l'objet et ouvre le formulaire d'un nouveau champ. */
async function startNewField(page: Page, objectTitle: string): Promise<void> {
  await openAs(page, 'ADMIN_TENANT', FIELDS_ROUTE);
  await expect(page.getByRole('heading', { name: 'Champs configurables' })).toBeVisible();
  await choose(page, dropdown(page, 0), objectTitle);
  const add = page.getByRole('button', { name: 'Nouveau champ' });
  await expect(add, "« Nouveau champ » absent : l'option vendable CUSTOM_FIELDS n'est pas active pour ce tenant, ou le rôle n'est pas administrateur").toBeVisible();
  await add.click();
}

/** Remplit libellé et clé du brouillon de champ. */
async function fillIdentity(page: Page, label: string, key: string): Promise<void> {
  await page.getByRole('textbox', { name: /^Libellé/ }).fill(label);
  await page.getByRole('textbox', { name: /^Clé technique/ }).fill(key);
}

async function save(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Champ enregistré')).toBeVisible();
}

/** Mémorise l'identifiant du champ créé (pour le nettoyage de fin d'exécution). */
async function remember(objectType: string, key: string): Promise<string> {
  const def = (await api().fieldDefinitions('ADMIN_TENANT', objectType)).find(d => d.fieldKey === key);
  expect(def, `Le champ ${key} n'existe pas côté serveur après enregistrement`).toBeTruthy();
  const fields = loadState().fields ?? { created: [] };
  fields.created.push({ objectType, id: def!.id });
  saveState({ fields });
  return def!.id;
}

test.describe('D — Champs personnalisés', () => {
  test('D1 · ADMIN_TENANT crée un champ texte pour les études', async ({ page }) => {
    const label = uniq('Numéro interne');
    const key = fieldKey('num');
    await test.step('Se connecter en ADMIN_TENANT', () => loginAs(page, 'ADMIN_TENANT'));
    await test.step('Administration → Personnalisation → Champs : objet « Études cliniques », nouveau champ texte', async () => {
      await startNewField(page, 'Études cliniques');
      await fillIdentity(page, label, key);
      await save(page);
    });
    await test.step('Le champ apparaît dans la liste de l\'objet', async () => {
      await expect(page.getByText(label)).toBeVisible();
      await expect(page.getByText(`clé ${key}`)).toBeVisible();
    });
    await remember('STUDY', key);
    saveState({ fields: { ...loadState().fields!, studyKey: key, studyLabel: label } });
  });

  test('D2 · ADMIN_TENANT crée un champ imprimable pour les factures (jamais sur un champ sensible)', async ({ page }) => {
    const label = uniq('Bon de commande');
    const key = fieldKey('po');
    await loginAs(page, 'ADMIN_TENANT');
    await test.step('Objet « Factures » : nouveau champ', async () => {
      await startNewField(page, 'Factures');
      await fillIdentity(page, label, key);
    });
    await test.step('Une case « sensible » rend « imprimable » impossible', async () => {
      await page.getByLabel('Champ sensible').check();
      await expect(page.getByLabel(/^Imprimable/)).toBeDisabled();
      await page.getByLabel('Champ sensible').uncheck();
      await expect(page.getByLabel(/^Imprimable/)).toBeEnabled();
    });
    await test.step('Cocher « Imprimable » et enregistrer', async () => {
      await page.getByLabel(/^Imprimable/).check();
      await save(page);
    });
    await test.step('La liste porte les badges attendus', async () => {
      const row = page.getByRole('listitem').filter({ hasText: label }).filter({ hasText: `clé ${key}` });
      await expect(row.getByText('Imprimable')).toBeVisible();
      await expect(row.getByText('Sensible')).toHaveCount(0);
    });
    await remember('INVOICE', key);
    saveState({ fields: { ...loadState().fields!, invoiceKey: key, invoiceLabel: label } });
  });

  test('D3 · ADMIN_TENANT crée un champ sensible pour les études (lecture réservée à CTC_PM)', async ({ page }) => {
    const label = uniq('Commentaire confidentiel');
    const key = fieldKey('conf');
    await loginAs(page, 'ADMIN_TENANT');
    await test.step('Objet « Études cliniques » : nouveau champ sensible', async () => {
      await startNewField(page, 'Études cliniques');
      await fillIdentity(page, label, key);
      await page.getByLabel('Champ sensible').check();
      // « ctc pm » est le libellé du rôle ROLE_CTC_PM dans les deux groupes de cases
      await page.getByRole('group', { name: /Qui peut lire/ }).getByLabel('ctc pm', { exact: true }).check();
      await page.getByRole('group', { name: /Qui peut le modifier/ }).getByLabel('ctc pm', { exact: true }).check();
      await save(page);
    });
    await test.step('Le champ apparaît avec le badge « Sensible »', async () => {
      const row = page.getByRole('listitem').filter({ hasText: label }).filter({ hasText: `clé ${key}` });
      await expect(row.getByText('Sensible')).toBeVisible();
    });
    await remember('STUDY', key);
    saveState({ fields: { ...loadState().fields!, sensitiveKey: key, sensitiveLabel: label } });
  });

  test('D4 · les valeurs sont saisies puis visibles ; le champ sensible est invisible d\'un rôle non autorisé', async ({ page }) => {
    const fields = loadState().fields;
    const studyKey = need(fields?.studyKey, 'le champ texte des études', 'D1 de tests/01-champs-personnalises.spec.ts');
    const sensitiveKey = need(fields?.sensitiveKey, 'le champ sensible des études', 'D3 de tests/01-champs-personnalises.spec.ts');
    const { studyLabel, sensitiveLabel } = fields!;
    const studyValue = `INT-${Date.now().toString(36)}`;
    const secret = `secret-${Date.now().toString(36)}`;
    let studyId = '';

    await test.step('CTC_PM crée une étude en saisissant les deux champs à l\'étape 2', async () => {
      await loginAs(page, 'CTC_PM');
      const study = await createStudyViaUi(page, {
        title: uniq('Étude champs E2E'), sponsor: 'Sponsor E2E', principalInvestigator: 'Dr. Champs',
        customValues: { [studyLabel!]: studyValue, [sensitiveLabel!]: secret },
      });
      studyId = study.id;
    });

    await test.step('CTC_PM voit les deux valeurs sur la fiche', async () => {
      await expect(page.locator(`[data-field="${studyKey}"]`)).toHaveText(studyValue);
      await expect(page.locator(`[data-field="${sensitiveKey}"]`)).toHaveText(secret);
      await expect(page.getByText(studyLabel!)).toBeVisible();
    });

    await test.step('CTC_COFI (rôle non listé) ouvre la fiche : la valeur ordinaire est lisible, le champ sensible absent', async () => {
      await loginAs(page, 'CTC_COFI');
      await page.goto(`/studies/${studyId}`);
      await expect(page.locator(`[data-field="${studyKey}"]`)).toHaveText(studyValue);
      await expect(page.getByText(sensitiveLabel!)).toHaveCount(0);
      await expect(page.getByText(secret)).toHaveCount(0);
    });

    await test.step('Côté API, la réponse d\'un rôle non autorisé ne contient pas la clé sensible', async () => {
      const asCofi = await api().getStudy('CTC_COFI', studyId);
      expect(Object.keys(asCofi.customFields ?? {})).not.toContain(sensitiveKey);
      const asPm = await api().getStudy('CTC_PM', studyId);
      expect(asPm.customFields?.[sensitiveKey]).toBe(secret);
    });
  });
});
