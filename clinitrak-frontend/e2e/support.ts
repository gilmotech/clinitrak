import { Page } from '@playwright/test';

/** Rôles de l'utilisateur factice : tous les modules sont visibles. */
export const ALL_ROLES = [
  'ROLE_SUPER_ADMIN', 'ROLE_ADMIN_TENANT', 'ROLE_CE_SECRETARY', 'ROLE_CTC_COFI', 'ROLE_PHARMACIST',
];

/** Modules souscrits par le tenant factice : tous (la claim `modules` filtre menu, tableau de bord et routes). */
export const ALL_MODULES = [
  'CTC', 'CTC_PATIENTS', 'CTC_MONITORING', 'CTC_QUALITY', 'CTC_FINANCE', 'CTC_STATISTICS', 'CTC_TRIALDESK',
  'ETHICS', 'PHARMACY', 'EXCHANGE', 'DOCUMENT', 'BILLING', 'CUSTOM_FIELDS',
];

/** Page vide au format Spring Data. */
export const EMPTY_PAGE = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 20, first: true, last: true };

/** Surcharges de réponses : sous-chaîne d'URL -> corps JSON (premier motif qui correspond). */
export type ApiMocks = Record<string, unknown>;

function fakeJwt(roles: string[]): string {
  const payload = {
    sub: 'marie.dupont@example.test', userId: 'u-1', firstName: 'Marie', lastName: 'Dupont',
    tenantId: 'saintluc', roles, modules: ALL_MODULES, exp: Math.floor(Date.now() / 1000) + 3600,
  };
  return `x.${Buffer.from(JSON.stringify(payload)).toString('base64')}.y`;
}

/** Ouvre une session factice (tokens dans le localStorage) et choisit le thème clair ou sombre. */
export async function seedSession(page: Page, theme: 'light' | 'dark', roles = ALL_ROLES): Promise<void> {
  const token = fakeJwt(roles);
  await page.addInitScript(([t, th]) => {
    localStorage.setItem('ct_access_token', t);
    localStorage.setItem('ct_refresh_token', 'refresh');
    localStorage.setItem('gds-theme', th);
  }, [token, theme]);
}

/** Répond à tous les appels /api sans backend : `mocks` d'abord, sinon une page vide. */
export async function mockApi(page: Page, mocks: ApiMocks = {}): Promise<void> {
  await page.route('**/api/**', route => {
    const url = route.request().url();
    const hit = Object.keys(mocks).find(k => url.includes(k));
    const body = hit ? mocks[hit] : route.request().method() === 'GET' ? EMPTY_PAGE : {};
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  // Flux SSE des notifications : réponse immédiate vide
  await page.route('**/notifications/stream**', route => route.fulfill({ status: 200, contentType: 'text/event-stream', body: '' }));
}
