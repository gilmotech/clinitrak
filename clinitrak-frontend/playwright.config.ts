import { defineConfig } from '@playwright/test';

/**
 * Parcours Playwright de CliniTrak. Le backend n'est pas lancé : tous les appels /api sont
 * mockés dans `e2e/support.ts`. Chrome système (pas de téléchargement de navigateur).
 */
export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/.results',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4300',
    channel: 'chrome',
    viewport: { width: 1366, height: 800 },
    locale: 'fr-FR',
  },
  webServer: {
    command: 'npx ng serve --port 4300',
    url: 'http://localhost:4300',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
