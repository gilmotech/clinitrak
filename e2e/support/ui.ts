import { expect, Locator, Page } from '@playwright/test';
import { account, env, slugDerivedFromEmail } from './env';
import { Role } from './roles';

const tenantFixed = new WeakSet<Page>();

/**
 * Le formulaire de connexion déduit le tenant de l'e-mail (`x@dev.clinitrak.local` -> `dev`). Si le tenant réel de
 * l'environnement de développement porte un autre slug, on force l'en-tête `X-Tenant-ID` sur les appels de l'API
 * (c'est un contournement de l'environnement de dev, pas un comportement testé).
 */
async function alignTenantHeader(page: Page, email: string): Promise<void> {
  if (slugDerivedFromEmail(email) === env.tenant.toLowerCase() || tenantFixed.has(page)) {
    return;
  }
  tenantFixed.add(page);
  await page.route('**/api/**', route => route.continue({ headers: { ...route.request().headers(), 'x-tenant-id': env.tenant } }));
}

/** Vide le stockage local de l'application (jetons internes, jeton du portail externe, tenant mémorisé). */
export async function clearSession(page: Page): Promise<void> {
  await page.goto('/auth/login');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
}

/**
 * Se connecte par le vrai formulaire (`/auth/login`) avec le compte de développement du rôle.
 * Remplace toute session précédente de la page.
 */
export async function loginAs(page: Page, role: Role): Promise<void> {
  const { email, password } = account(role);
  await alignTenantHeader(page, email);
  await clearSession(page);
  await page.goto('/auth/login');
  await page.getByLabel('Adresse email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page, `Connexion de ${role} <${email}> : le tableau de bord n'est pas affiché`).toHaveURL(/\/dashboard/, { timeout: 30_000 });
}

/** Ouvre une route interne et vérifie que le garde de routes ne renvoie pas vers /forbidden ni vers la connexion. */
export async function openAs(page: Page, role: Role, route: string): Promise<void> {
  await page.goto(route);
  await expect(page, `${role} est refoulé de ${route} par le garde de routes du frontend`)
    .toHaveURL(url => url.pathname === route || url.pathname.startsWith(`${route}/`), { timeout: 15_000 });
}

/** n-ième `p-dropdown` visible de la page (ou du conteneur). */
export function dropdown(scope: Page | Locator, index: number): Locator {
  return scope.locator('p-dropdown:visible').nth(index);
}

/** Ouvre un `p-dropdown` et choisit l'option d'intitulé exact. */
export async function choose(page: Page, select: Locator, optionLabel: string): Promise<void> {
  // Le libellé affiché (et non tout le texte du composant, qui contient aussi les options quand la liste est ouverte)
  // prouve que la valeur est prise ; le formulaire peut se réinitialiser après son chargement asynchrone : on réessaie.
  const label = select.locator('.p-dropdown-label');
  await expect(async () => {
    if (!(await label.innerText()).includes(optionLabel)) {
      await select.click();
      await page.getByRole('option', { name: optionLabel, exact: true }).click();
    }
    await expect(label).toContainText(optionLabel, { timeout: 1_500 });
  }).toPass({ timeout: 15_000 });
}

/** Saisit une date `jj/mm/aaaa` dans un `p-calendar` (champ texte) et ferme le calendrier. */
export async function fillCalendar(calendar: Locator, ddmmyyyy: string): Promise<void> {
  const input = calendar.locator('input').first();
  await input.click();
  await input.fill('');
  await input.pressSequentially(ddmmyyyy, { delay: 15 });   // le p-calendar n'analyse la saisie qu'aux évènements clavier
  await input.press('Tab');                                  // la perte de focus valide la date et referme le calendrier
}

/** Saisit un nombre dans un `p-inputNumber`. */
export async function fillNumber(inputNumber: Locator, value: string): Promise<void> {
  const input = inputNumber.locator('input').first();
  await input.fill(value);
  await input.press('Tab');
}

/** `jj/mm/aaaa` du jour, décalé de `offsetDays`. */
export function frDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

/** Extrait un UUID de la fin de l'URL courante (`/studies/<uuid>`). */
export function idFromUrl(page: Page): string {
  const m = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i.exec(page.url());
  if (!m) {
    throw new Error(`Aucun identifiant dans l'URL ${page.url()}`);
  }
  return m[1];
}

/**
 * Ligne d'un tableau paginé (`p-table`) contenant le texte, en tournant les pages jusqu'à la trouver : la liste s'allonge à
 * chaque exécution de la recette, la ligne créée n'est plus forcément sur la première page.
 * Retourne la ligne ; si elle reste introuvable, l'assertion de l'appelant échoue avec son propre message.
 */
export async function rowAcrossPages(page: Page, text: string | RegExp): Promise<Locator> {
  const row = page.getByRole('row').filter({ hasText: text }).first();
  await page.getByRole('row').nth(1).waitFor({ timeout: 15_000 }).catch(() => undefined);   // 1re ligne de données
  for (let i = 0; i < 50; i++) {
    if (await row.isVisible()) {
      return row;
    }
    const next = page.locator('.p-paginator-next');
    if ((await next.count()) === 0 || (await next.first().isDisabled())) {
      break;
    }
    await next.first().click();
  }
  return row;
}
