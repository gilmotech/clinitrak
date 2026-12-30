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
  await page.getByRole('textbox', { name: 'Mot de passe' }).fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page, `Connexion de ${role} <${email}> : le tableau de bord n'est pas affiché`).toHaveURL(/\/dashboard/, { timeout: 30_000 });
}

/** Ouvre une route interne et vérifie que le garde de routes ne renvoie pas vers /forbidden ni vers la connexion. */
export async function openAs(page: Page, role: Role, route: string): Promise<void> {
  await page.goto(route);
  await expect(page, `${role} est refoulé de ${route} par le garde de routes du frontend`)
    .toHaveURL(url => url.pathname === route || url.pathname.startsWith(`${route}/`), { timeout: 15_000 });
}

/** n-ième `gds-select` visible de la page (ou du conteneur). */
export function dropdown(scope: Page | Locator, index: number): Locator {
  return scope.locator('gds-select:visible').nth(index);
}

/** Ouvre un `gds-select` et choisit l'option d'intitulé exact. */
export async function choose(page: Page, select: Locator, optionLabel: string): Promise<void> {
  // Le libellé affiché (le combobox) prouve que la valeur est prise ; le formulaire peut se réinitialiser après son
  // chargement asynchrone : on réessaie.
  const label = select.getByRole('combobox');
  await expect(async () => {
    if (!(await label.innerText()).includes(optionLabel)) {
      await label.click();
      await page.getByRole('option', { name: optionLabel, exact: true }).click();
    }
    await expect(label).toContainText(optionLabel, { timeout: 1_500 });
  }).toPass({ timeout: 15_000 });
}

/** Choisit une date `jj/mm/aaaa` dans un `gds-date-picker` (champ en lecture seule : on passe par le calendrier). */
export async function fillCalendar(calendar: Locator, ddmmyyyy: string): Promise<void> {
  const [dd, mm, yyyy] = ddmmyyyy.split('/');
  const iso = `${yyyy}-${mm}-${dd}`;
  const page = calendar.page();
  await calendar.locator('input').first().click();
  const day = page.locator(`gds-calendar button[data-date="${iso}"]`);
  for (let i = 0; i < 36 && !(await day.isVisible()); i++) {
    await page.locator('gds-calendar').getByRole('button', { name: /^(Suivant|Next)/i }).click();
  }
  await day.click();
  await expect(calendar.locator('input').first()).toHaveValue(ddmmyyyy);
}

/** Saisit un nombre dans un `gds-input-number`. */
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
    const next = page.getByRole('button', { name: 'Page suivante' });
    if ((await next.count()) === 0 || (await next.first().isDisabled())) {
      break;
    }
    await next.first().click();
  }
  return row;
}

/** Champ saisissable portant ce placeholder (le composant `gds-*` hôte recopie l'attribut : on ne vise que l'`input`/`textarea`). */
export function ph(scope: Page | Locator, placeholder: string): Locator {
  return scope.getByPlaceholder(placeholder).and(scope.locator('input, textarea'));
}

/** Saisit une facture manuelle d'une ligne (2 × 100 € à 21 %) dans `/billing/new`, sans l'enregistrer. */
export async function fillManualInvoice(page: Page, customer: string, description: string): Promise<void> {
  await page.getByLabel('Nom', { exact: false }).first().fill(customer);
  await page.getByLabel(/Description/).first().fill(description);
  await fillNumber(page.locator('gds-input-number').filter({ hasText: 'Quantité' }).first(), '2');
  await fillNumber(page.locator('gds-input-number').filter({ hasText: 'Prix unit. HT' }).first(), '100');
  await fillNumber(page.locator('gds-input-number').filter({ hasText: 'TVA %' }).first(), '21');
}

/** Une échéance du plan de facturation (dialogue « Plan de facturation »). */
export interface PlanRow { label: string; dueDate: string; amount: string }

/**
 * Renseigne le dialogue « Plan de facturation » : client, TVA puis les échéances (la première existe déjà, les suivantes
 * sont ajoutées par « Ajouter une échéance »). Les dates sont saisies au format ISO dans le champ date natif.
 */
export async function fillBillingPlan(dialog: Locator, customer: string, vat: string, rows: PlanRow[]): Promise<void> {
  await dialog.getByLabel(/Client à facturer/).fill(customer);
  await fillNumber(dialog.locator('gds-input-number').filter({ hasText: 'TVA (%)' }), vat);
  for (const [i, row] of rows.entries()) {
    if (i > 0) {
      await dialog.getByRole('button', { name: 'Ajouter une échéance' }).click();
    }
    await dialog.getByLabel(`Libellé de l’échéance ${i + 1}`).fill(row.label);
    await dialog.getByLabel(`Date de l’échéance ${i + 1}`).fill(row.dueDate);
    const amount = dialog.getByLabel(`Montant de l’échéance ${i + 1}`);
    await amount.fill(row.amount);
    await amount.press('Tab');
  }
}
