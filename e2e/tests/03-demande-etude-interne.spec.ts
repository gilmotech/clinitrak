import { expect, test } from '@playwright/test';
import { api } from '../support/api';
import { changeStudyStatusViaUi, createStudyViaUi } from '../support/flows';
import { requireEnvironment } from '../support/health';
import { loadState, saveState, uniq } from '../support/state';
import { loginAs } from '../support/ui';

/**
 * Scénario B — Demande d'étude interne : CTC_PM crée directement l'étude puis la soumet
 * (Étape 3 de docs/RECETTE-FLUX.md). Pas de portail ni de traitement de demande d'échange.
 */
requireEnvironment();

test.describe('B — Demande d\'étude interne', () => {
  test('B1 · CTC_PM crée l\'étude (étape « Détails » avec le champ configurable) puis la soumet', async ({ page }) => {
    const fields = loadState().fields;
    const studyValue = `INT-${Date.now().toString(36)}`;
    const customValues = fields?.studyKey && fields.studyLabel ? { [fields.studyLabel]: studyValue } : undefined;
    let studyId = '';
    let title = '';

    await test.step('Se connecter en CTC_PM', () => loginAs(page, 'CTC_PM'));

    await test.step('Études → Nouvelle étude (/studies/new) : 3 étapes, puis « Créer l\'étude »', async () => {
      title = uniq('Étude interne');
      const study = await createStudyViaUi(page, { title, sponsor: 'Service interne E2E', principalInvestigator: 'Dr. Interne', customValues });
      studyId = study.id;
      saveState({ internalStudy: study });
    });

    await test.step('La fiche affiche l\'étude au statut Brouillon et, si défini, le champ configurable', async () => {
      await expect(page.getByText(title).first()).toBeVisible();
      expect((await api().getStudy('CTC_PM', studyId)).currentStatus).toBe('DRAFT');
      if (fields?.studyKey && customValues) {
        await expect(page.locator(`[data-field="${fields.studyKey}"]`)).toHaveText(studyValue);
      }
    });

    await test.step('Modifier le statut → Soumis', async () => {
      await changeStudyStatusViaUi(page, studyId, 'Soumis', 'SUBMITTED', 'Soumission interne');
    });

    // Si le scénario A n'a pas fourni d'étude de départ pour la suite, celle-ci prend le relais.
    if (!loadState().flowStudy) {
      saveState({ flowStudy: loadState().internalStudy });
    }
  });
});
