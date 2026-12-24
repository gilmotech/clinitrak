import { test, expect, Page } from '@playwright/test';
import { mockApi } from './support';

/** Thème sans session : pas de seedSession (écrans publics). */
async function setTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.addInitScript(th => localStorage.setItem('gds-theme', th), theme);
}

const USER = {
  id: 'u-1', email: 'marie.dupont@saintluc.test', firstName: 'Marie', lastName: 'Dupont',
  tenantId: 'saintluc', roles: ['ROLE_ADMIN_TENANT'],
};

function fakeJwt(): string {
  const payload = { sub: USER.email, userId: USER.id, tenantId: 'saintluc', roles: USER.roles, exp: Math.floor(Date.now() / 1000) + 3600 };
  return `x.${Buffer.from(JSON.stringify(payload)).toString('base64')}.y`;
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`authentification — thème ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await setTheme(page, theme);
      await mockApi(page);
    });

    test('connexion', async ({ page }) => {
      await page.goto('/auth/login');
      await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Se connecter/ })).toBeVisible();
      await page.screenshot({ path: `e2e/.results/auth-login-${theme}.png` });
    });

    test('connexion : erreurs de validation', async ({ page }) => {
      await page.goto('/auth/login');
      await page.getByRole('button', { name: /Se connecter/ }).click();
      await expect(page.getByText("L'adresse email est obligatoire")).toBeVisible();
      await expect(page.getByText('Le mot de passe est obligatoire')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/auth-login-validation-${theme}.png` });
    });

    test('connexion : identifiants refusés (401)', async ({ page }) => {
      await page.route('**/api/v1/auth/login', route =>
        route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ detail: 'Identifiants invalides' }) }));
      await page.goto('/auth/login');
      await page.getByRole('textbox', { name: /Adresse email/ }).fill('marie.dupont@saintluc.test');
      await page.getByRole('textbox', { name: 'Mot de passe' }).fill('motdepasse1');
      await page.getByRole('button', { name: /Se connecter/ }).click();
      await expect(page.getByRole('alert').filter({ hasText: 'Identifiants invalides' })).toBeVisible();
      await expect(page).toHaveURL(/\/auth\/login/);
      await page.screenshot({ path: `e2e/.results/auth-login-401-${theme}.png` });
    });

    test('connexion réussie vers /dashboard', async ({ page }) => {
      await page.route('**/api/v1/auth/login', route =>
        route.fulfill({
          status: 200, contentType: 'application/json',
          body: JSON.stringify({ accessToken: fakeJwt(), refreshToken: 'refresh', tokenType: 'Bearer', expiresIn: 3600, user: USER }),
        }));
      await page.goto('/auth/login');
      await page.getByRole('textbox', { name: /Adresse email/ }).fill(USER.email);
      await page.getByRole('textbox', { name: 'Mot de passe' }).fill('motdepasse1');
      await page.getByRole('button', { name: /Se connecter/ }).click();
      await expect(page.getByText('Connexion réussie')).toBeVisible();
      await page.screenshot({ path: `e2e/.results/auth-login-succes-${theme}.png` });
      await expect(page).toHaveURL(/\/dashboard/);
    });

    test('portail Exchange : accueil', async ({ page }) => {
      await page.goto('/exchange');
      await expect(page.getByRole('heading', { name: 'Portail de soumission clinique' })).toBeVisible();
      await page.screenshot({ path: `e2e/.results/auth-exchange-accueil-${theme}.png`, fullPage: true });
    });

    test('portail Exchange : connexion', async ({ page }) => {
      await page.goto('/exchange/login');
      await expect(page.getByRole('heading', { name: 'CliniTrak Exchange' })).toBeVisible();
      await page.screenshot({ path: `e2e/.results/auth-exchange-login-${theme}.png` });
    });

    test('portail Exchange : inscription', async ({ page }) => {
      await page.goto('/exchange/register');
      await expect(page.getByRole('button', { name: /Créer mon compte/ })).toBeVisible();
      await page.screenshot({ path: `e2e/.results/auth-exchange-inscription-${theme}.png`, fullPage: true });
    });
  });
}
