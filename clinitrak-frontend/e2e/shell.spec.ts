import { test, expect } from '@playwright/test';
import { mockApi, seedSession } from './support';

for (const theme of ['light', 'dark'] as const) {
  test(`shell applicatif en thème ${theme}`, async ({ page }) => {
    await seedSession(page, theme);
    await mockApi(page);
    await page.goto('/dashboard');
    await expect(page.getByRole('link', { name: 'Études' })).toBeVisible();
    await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /^((?!dark).)*$/);
    await page.screenshot({ path: `e2e/.results/shell-${theme}.png` });
  });
}
