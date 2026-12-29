import { expect, test } from '@playwright/test';
import { api } from '../support/api';
import { changeStudyStatusViaUi, flowStudy } from '../support/flows';
import { requireEnvironment } from '../support/health';
import { loadState, need, saveState } from '../support/state';
import { choose, dropdown, fillCalendar, frDate, loginAs, openAs } from '../support/ui';

/**
 * Scénario C1 — Comité d'éthique (étapes 4 et 5 de docs/RECETTE-FLUX.md) :
 * CE_SECRETARY crée l'avis, CE_COORDINATOR décide « Approuvé », CTC_PM passe l'étude en Approuvé puis En cours.
 * Point de départ : une étude soumise (scénarios A ou B).
 */
requireEnvironment();

const PRODUCER = 'tests/04-comite-ethique.spec.ts';

test.describe('C1 — Comité d\'éthique', () => {
  test('C1.1 · CE_SECRETARY crée l\'avis (/ethics/reviews/new)', async ({ page }, testInfo) => {
    const study = await flowStudy(testInfo, 'SUBMITTED');
    await loginAs(page, 'CE_SECRETARY');

    await test.step('Éthique → Avis → Nouvel avis : identification de l\'étude', async () => {
      await openAs(page, 'CE_SECRETARY', '/ethics/reviews/new');
      await expect(page.getByRole('heading', { name: 'Nouvel avis CE' })).toBeVisible();
      await page.getByPlaceholder('xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx').fill(study.id);
      await choose(page, dropdown(page, 0), 'Initial');
      await page.getByPlaceholder('Nom du rapporteur désigné').fill('Dr. Rapporteur E2E');
      await page.getByRole('button', { name: 'Suivant' }).click();
    });

    await test.step('Détails : date de soumission, commentaire, « Soumettre l\'avis »', async () => {
      await fillCalendar(page.locator('p-calendar:visible').first(), frDate());
      await page.getByPlaceholder('Informations complémentaires sur la soumission...').fill('Avis créé par la recette E2E');
      await page.getByRole('button', { name: "Soumettre l'avis" }).click();
      await expect(page.getByText('Avis CE soumis avec succès.')).toBeVisible();
    });

    await test.step('Un numéro CE est généré et l\'avis est « En attente »', async () => {
      const [review] = await api().reviewsByStudy('CE_SECRETARY', study.id);
      expect(review, `Aucun avis CE trouvé pour l'étude ${study.id}`).toBeTruthy();
      expect(review.ethicsNumber).toBeTruthy();
      expect(review.decision).toBe('PENDING');
      saveState({ review: { id: review.id, ethicsNumber: review.ethicsNumber } });
      await expect(page).toHaveURL(/\/ethics\/reviews$/);
      await expect(page.getByText(review.ethicsNumber)).toBeVisible();
    });
  });

  test('C1.2 · CE_COORDINATOR enregistre la décision « Approuvé »', async ({ page }) => {
    const review = need(loadState().review, 'l\'avis CE', `${PRODUCER} (C1.1)`);
    await loginAs(page, 'CE_COORDINATOR');

    await test.step('Ouvrir /ethics/reviews/:id/decision', async () => {
      await openAs(page, 'CE_COORDINATOR', `/ethics/reviews/${review.id}/decision`);
      await expect(page.getByRole('heading', { name: `Décision CE — ${review.ethicsNumber}` })).toBeVisible();
    });

    await test.step('Choisir « Approuvé », saisir la date de décision et enregistrer', async () => {
      await choose(page, dropdown(page, 0), 'Approuvé');
      await fillCalendar(page.locator('p-calendar:visible').first(), frDate());
      await page.getByPlaceholder("Motivations, conditions d'approbation, informations complémentaires requises...").fill('Approuvé en recette E2E');
      await page.getByRole('button', { name: 'Enregistrer la décision' }).click();
      await expect(page.getByText('Décision enregistrée.')).toBeVisible();
    });

    await test.step('L\'avis passe à « Approuvé »', async () => {
      const reviews = await api().reviewsByStudy('CE_COORDINATOR', loadState().flowStudy!.id);
      expect(reviews.find(r => r.id === review.id)?.decision).toBe('APPROVED');
    });
  });

  test('C1.3 · CTC_PM passe l\'étude en Approuvé puis En cours', async ({ page }) => {
    const study = need(loadState().flowStudy, 'l\'étude de départ', 'tests/02 ou tests/03');
    need(loadState().review, 'l\'avis CE approuvé', `${PRODUCER} (C1.2)`);
    await loginAs(page, 'CTC_PM');
    await test.step('Fiche étude → Modifier le statut → Approuvé', () => changeStudyStatusViaUi(page, study.id, 'Approuvé', 'APPROVED', 'Avis favorable du comité'));
    await test.step('Fiche étude → Modifier le statut → En cours', () => changeStudyStatusViaUi(page, study.id, 'En cours', 'ONGOING', 'Ouverture de l\'étude'));
  });
});
