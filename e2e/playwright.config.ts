import { defineConfig, devices } from '@playwright/test';
import { env } from './support/env';

/** Canal du navigateur : `chrome` (défaut, Google Chrome installé) ; `chromium` ou vide = Chromium de Playwright. */
const rawChannel = process.env['E2E_BROWSER_CHANNEL'] ?? 'chrome';
const browserChannel = rawChannel === 'chromium' ? '' : rawChannel;

/**
 * Configuration Playwright de la recette de bout en bout CliniTrak.
 *
 * - un seul navigateur (chromium), un seul worker : les scénarios partagent des données (étude, contrat...)
 *   et s'exécutent dans l'ordre des fichiers (01- à 07-) ;
 * - vidéo systématique, trace et capture d'écran conservées en cas d'échec ;
 * - rapport HTML dans `playwright-report/`, vidéos et traces dans `test-results/`.
 */
export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  globalSetup: './global-setup.ts',
  globalTeardown: './global-teardown.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env['CI'],
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: env.baseUrl,
    video: 'on',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'fr-BE',
    timezoneId: 'Europe/Brussels',
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
    acceptDownloads: true,
  },
  // Google Chrome du système par défaut (aucun téléchargement de Chromium) ; E2E_BROWSER_CHANNEL=chromium utilise
  // le Chromium de Playwright (`npx playwright install chromium`), E2E_BROWSER_CHANNEL= (vide) aussi.
  projects: [{
    name: 'chromium',
    use: { ...devices['Desktop Chrome'], ...(browserChannel ? { channel: browserChannel } : {}) },
  }],
});
