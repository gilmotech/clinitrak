import { test, expect } from '@playwright/test';
import { mockApi, seedSession } from './support';

const TENANTS = [
  { id: 't1', name: 'Clinique Saint-Luc', slug: 'saintluc', domain: 'saintluc.clinitrak.be', activeModules: ['STUDIES', 'ETHICS', 'CTC'],
    subscriptionType: 'ENTERPRISE', subscriptionTypeLabel: 'Entreprise', status: 'ACTIVE', statusLabel: 'Actif', createdAt: '2025-03-14T09:12:00' },
  { id: 't2', name: 'Hôpital Erasme', slug: 'erasme', domain: 'erasme.clinitrak.be', activeModules: ['STUDIES', 'PHARMACY'],
    subscriptionType: 'PROFESSIONAL', subscriptionTypeLabel: 'Professionnel', status: 'INACTIVE', statusLabel: 'Inactif', createdAt: '2025-06-02T14:30:00' },
  { id: 't3', name: 'Centre Pasteur', slug: 'pasteur', activeModules: ['DOCUMENTS'],
    subscriptionType: 'BASIC', subscriptionTypeLabel: 'Basique', status: 'SUSPENDED', statusLabel: 'Suspendu', createdAt: '2026-01-20T08:00:00' },
];

const AUDIT = [
  { id: 'a1', tenantId: 'saintluc-0001', userId: 'u-1234abcd', action: 'CREATE', entityType: 'Study', entityId: 'st-98765', newValue: '{"title":"Étude X"}', ipAddress: '10.0.0.12', timestamp: '2026-12-01T10:15:30' },
  { id: 'a2', tenantId: 'saintluc-0001', userId: 'u-5678efgh', action: 'UPDATE', entityType: 'Study', entityId: 'st-98765', oldValue: '{"status":"DRAFT","title":"Étude X","phase":"II"}', ipAddress: '10.0.0.15', timestamp: '2026-12-02T11:00:00' },
  { id: 'a3', tenantId: 'erasme-0002', userId: 'u-1234abcd', action: 'DELETE', entityType: 'Document', entityId: 'doc-11111', oldValue: 'rapport.pdf', ipAddress: '10.0.1.4', timestamp: '2026-12-03T16:45:10' },
  { id: 'a4', tenantId: 'erasme-0002', userId: 'u-9999zzzz', action: 'LOGIN', ipAddress: '192.168.1.20', timestamp: '2026-12-04T08:01:00' },
  { id: 'a5', tenantId: 'pasteur-0003', userId: 'u-1234abcd', action: 'EXPORT', entityType: 'Report', timestamp: '2026-12-05T17:20:00' },
];

const MOCKS = {
  '/admin/tenants/t1/statistics': { tenantId: 't1', tenantName: 'Clinique Saint-Luc', userCount: 42, studyCount: 18, activeStudies: 11, moduleUsage: { STUDIES: 120, ETHICS: 45 } },
  '/admin/tenants': TENANTS,
  '/admin/audit': AUDIT,
  '/admin/health': { status: 'DOWN', services: { database: 'UP', redis: 'UP', minio: 'DOWN', rabbitmq: 'UP' }, checkedAt: '2026-12-24T07:45:12' },
};

const SCREENS = [
  { name: 'dashboard', route: '/admin', title: 'Tableau de bord système' },
  { name: 'tenants', route: '/admin/tenants', title: 'Gestion des tenants' },
  { name: 'tenant-config', route: '/admin/tenants/t1/config', title: 'Configuration — Clinique Saint-Luc' },
  { name: 'users', route: '/admin/users', title: 'Gestion des utilisateurs' },
  { name: 'audit', route: '/admin/audit', title: "Journal d'audit" },
];

for (const theme of ['light', 'dark'] as const) {
  for (const screen of SCREENS) {
    test(`admin ${screen.name} en thème ${theme}`, async ({ page }) => {
      await seedSession(page, theme);
      await mockApi(page, MOCKS);
      await page.goto(screen.route);
      await expect(page.getByRole('heading', { name: screen.title, level: 1 })).toBeVisible();
      if (screen.name === 'tenants') await expect(page.getByText('Clinique Saint-Luc')).toBeVisible();
      if (screen.name === 'audit') await expect(page.getByText('Exporter Excel')).toBeVisible();
      if (screen.name === 'dashboard') await expect(page.getByText('Dégradation détectée')).toBeVisible();
      await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /^((?!dark).)*$/);
      await page.screenshot({ path: `e2e/.results/admin-${screen.name}-${theme}.png`, fullPage: true });
    });
  }
}

test('admin : ouverture de la modale de création de tenant', async ({ page }) => {
  await seedSession(page, 'dark');
  await mockApi(page, MOCKS);
  await page.goto('/admin/tenants');
  await page.getByRole('button', { name: 'Nouveau tenant' }).click();
  const dialog = page.getByRole('dialog', { name: 'Créer un nouveau tenant' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Nom')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Créer le tenant' })).toBeDisabled();
  await page.screenshot({ path: 'e2e/.results/admin-tenants-modal-dark.png' });
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toBeHidden();
});

test('admin : sélection d\'un utilisateur et gestion de ses rôles', async ({ page }) => {
  await seedSession(page, 'light');
  await mockApi(page, MOCKS);
  await page.goto('/admin/users');
  await page.getByText('secretaire@clinique.be').click();
  await expect(page.getByText('Rôles — secretaire@clinique.be')).toBeVisible();
  await page.screenshot({ path: 'e2e/.results/admin-users-selected-light.png', fullPage: true });
});
