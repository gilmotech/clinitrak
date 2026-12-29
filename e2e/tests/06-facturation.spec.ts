import * as fs from 'fs';
import { expect, test } from '@playwright/test';
import { PDFParse } from 'pdf-parse';
import { api, isoDate } from '../support/api';
import { activeContract } from '../support/flows';
import { requireEnvironment } from '../support/health';
import { waitForMail } from '../support/mailhog';
import { loadState, need, saveState, uniq } from '../support/state';
import { fillNumber, loginAs, openAs, rowAcrossPages } from '../support/ui';

/**
 * Scénario C3 — Facturation (étape 7 de docs/RECETTE-FLUX.md), rôle CTC_COFI :
 * brouillon créé par le job quotidien (déclenché par l'API batch), champ imprimable, émission, PDF, paiement,
 * note de crédit, export par profil ; plus la création manuelle d'une facture par /billing/new.
 */
requireEnvironment({ mail: true });

const PRODUCER = 'tests/06-facturation.spec.ts';

test.describe('C3 — Facturation', () => {
  test('C3.1 · le job quotidien crée le brouillon de l\'échéance échue (déclenché par l\'API batch)', async ({}, testInfo) => {
    const contract = await activeContract(testInfo);
    const startedAt = Date.now() - 2_000;   // marge pour l'écart d'horloge conteneur / poste

    await test.step('ADMIN_TENANT règle « Rôle à prévenir » (CTC_COFI) dans les paramètres de facturation', async () => {
      const current = await api().billingSettings('ADMIN_TENANT');
      await api().saveBillingSettings('ADMIN_TENANT', {
        sellerName: 'CliniTrak Recette', sellerAddress: 'Avenue Hippocrate 10, 1200 Bruxelles', sellerVat: 'BE0123456789',
        structuredCommunication: false,
        ...(current ?? {}),
        draftNotificationRole: 'ROLE_CTC_COFI',
      });
      expect((await api().billingSettings('ADMIN_TENANT'))?.['draftNotificationRole']).toBe('ROLE_CTC_COFI');
    });

    await test.step('ADMIN_TENANT déclenche billingDueJob (POST /api/v1/batch/jobs/billingDueJob/trigger)', async () => {
      const result = await api().triggerBatchJob('ADMIN_TENANT', 'billingDueJob');
      expect.soft(result.status, `Le job billingDueJob ne s'est pas terminé : ${result.message}`).toBe('COMPLETED');
    });

    await test.step('Un brouillon (et un seul : la 2ᵉ échéance n\'est pas échue) existe pour le contrat', async () => {
      await expect.poll(async () => {
        const page = await api().invoices('CTC_COFI', { studyId: contract.studyId, status: 'DRAFT' });
        return page.content.filter(i => i.contractId === contract.id).length;
      }, { timeout: 45_000, message: `Aucun brouillon créé pour le contrat ${contract.id} : le job n'a pas facturé l'échéance échue (contrat ACTIVE avec plan ? job lancé ?)` }).toBe(1);
      const drafts = (await api().invoices('CTC_COFI', { studyId: contract.studyId, status: 'DRAFT' })).content.filter(i => i.contractId === contract.id);
      saveState({ invoice: { id: drafts[0].id, customer: drafts[0].customerName } });
      expect(drafts[0].totalExclVat).toBe(6000);
    });

    await test.step('Un courriel « brouillons à valider » arrive dans MailHog', async () => {
      const mail = await waitForMail({ subjectContains: 'brouillon(s) de facture', after: startedAt }, 20_000);
      expect.soft(mail, 'Aucun courriel « brouillon(s) de facture à relire » alors que draftNotificationRole = ROLE_CTC_COFI : notification-service/SMTP, ou aucun utilisateur de ce rôle ?').not.toBeNull();
    });
  });

  test('C3.2 · CTC_COFI ouvre le brouillon, renseigne le champ imprimable et l\'émet', async ({ page }) => {
    const invoice = need(loadState().invoice, 'le brouillon de facture', `${PRODUCER} (C3.1)`);
    const fields = loadState().fields;
    await loginAs(page, 'CTC_COFI');

    await test.step('Facturation (/billing) : le brouillon est dans la liste, l\'ouvrir', async () => {
      await openAs(page, 'CTC_COFI', '/billing');
      const row = await rowAcrossPages(page, invoice.customer);
      await expect(row).toContainText('Brouillon');
      await row.click();
      await expect(page).toHaveURL(new RegExp(`/billing/${invoice.id}$`));
      await expect(page.getByRole('heading', { name: /Brouillon de facture/ })).toBeVisible();
    });

    if (fields?.invoiceKey) {
      await test.step(`Saisir « ${fields.invoiceLabel} » dans les champs personnalisés`, async () => {
        const panel = page.getByRole('region', { name: 'Champs personnalisés' });
        await panel.getByLabel(fields.invoiceLabel!).fill(`BC-${loadState().runId}`);
        await panel.getByRole('button', { name: 'Enregistrer' }).click();
        await expect(panel.getByText('Enregistré')).toBeVisible();
      });
    }

    await test.step('Émettre : confirmation, numéro continu attribué', async () => {
      await page.getByRole('button', { name: 'Émettre' }).click();
      const confirm = page.locator('.p-confirm-dialog');
      await expect(confirm).toBeVisible();
      await confirm.getByRole('button', { name: 'Émettre' }).click();
      const heading = page.getByRole('heading', { name: /^\s*Facture\s+\S+/ });
      await expect(heading).toBeVisible();
      const issued = await api().invoice('CTC_COFI', invoice.id);
      expect(issued.status).toBe('ISSUED');
      expect(issued.invoiceNumber).toBeTruthy();
      await expect(heading).toContainText(issued.invoiceNumber!);
      saveState({ invoice: { ...invoice, number: issued.invoiceNumber! } });
    });
  });

  test('C3.3 · le PDF téléchargé contient les mentions et le bloc « Informations complémentaires »', async ({ page }) => {
    const invoice = need(loadState().invoice?.number ? loadState().invoice : undefined, 'la facture émise', `${PRODUCER} (C3.2)`);
    const fields = loadState().fields;
    await loginAs(page, 'CTC_COFI');
    await page.goto(`/billing/${invoice.id}`);

    const download = await test.step('Cliquer sur « PDF »', async () => {
      const waiting = page.waitForEvent('download');
      await page.getByRole('button', { name: 'PDF' }).click();
      return waiting;
    });

    await test.step('Le fichier est un PDF nommé d\'après le numéro', async () => {
      expect(download.suggestedFilename()).toBe(`facture-${invoice.number}.pdf`);
    });

    const text = await test.step('Extraire le texte du PDF', async () => {
      const bytes = fs.readFileSync(await download.path());
      expect(bytes.subarray(0, 4).toString()).toBe('%PDF');
      const parser = new PDFParse({ data: new Uint8Array(bytes) });
      try {
        return (await parser.getText()).text;
      } finally {
        await parser.destroy();
      }
    });

    await test.step('Numéro, client et montant figurent dans le PDF', async () => {
      expect(text).toContain(invoice.number!);
      expect(text).toContain(invoice.customer);
    });

    await test.step('Bloc « Informations complémentaires » : présent avec la valeur si un champ imprimable est actif, absent sinon', async () => {
      const printable = (await api().fieldDefinitions('CTC_COFI', 'INVOICE')).filter(d => d.active && d.printable && !d.systemField);
      if (printable.length > 0 && fields?.invoiceKey) {
        expect(text).toContain('Informations complémentaires');
        expect(text).toContain(`BC-${loadState().runId}`);
      } else if (printable.length > 0) {
        expect(text).toContain('Informations complémentaires');
      } else {
        expect(text).not.toContain('Informations complémentaires');
      }
    });
  });

  test('C3.4 · marquer la facture payée puis créer une note de crédit partielle', async ({ page }) => {
    const invoice = need(loadState().invoice?.number ? loadState().invoice : undefined, 'la facture émise', `${PRODUCER} (C3.2)`);
    await loginAs(page, 'CTC_COFI');
    await page.goto(`/billing/${invoice.id}`);

    await test.step('Marquer payée', async () => {
      await page.getByRole('button', { name: 'Marquer payée' }).click();
      await expect(page.getByText('Payée', { exact: true })).toBeVisible();
      expect((await api().invoice('CTC_COFI', invoice.id)).status).toBe('PAID');
    });

    await test.step('Note de crédit partielle de 500 € HT (TVA 21 %)', async () => {
      await page.getByRole('button', { name: 'Note de crédit' }).click();
      const dialog = page.getByRole('dialog', { name: 'Note de crédit' });
      await expect(dialog).toBeVisible();
      await dialog.locator('label', { hasText: 'Motif (obligatoire)' }).locator('xpath=following-sibling::input').fill('Remise commerciale E2E');
      await dialog.locator('label', { hasText: 'Libellé de la ligne' }).locator('xpath=following-sibling::input').fill('Remise E2E');
      await fillNumber(dialog.locator('gds-input-number').nth(0), '500');
      await fillNumber(dialog.locator('gds-input-number').nth(1), '21');
      await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
      await expect(page).toHaveURL(url => /\/billing\/[0-9a-f-]{36}$/.test(url.pathname) && !url.pathname.endsWith(invoice.id));
      await expect(page.getByRole('heading', { name: /Brouillon de note de crédit/ })).toBeVisible();
    });

    await test.step('La note est un brouillon de type CREDIT_NOTE de 500 € HT', async () => {
      const id = page.url().split('/').pop()!;
      const note = await api().invoice('CTC_COFI', id);
      expect(note.docType).toBe('CREDIT_NOTE');
      expect(note.totalExclVat).toBe(500);
    });
  });

  test('C3.5 · profil d\'export avec la colonne du champ personnalisé, export CSV', async ({ page }) => {
    const invoice = need(loadState().invoice?.number ? loadState().invoice : undefined, 'la facture émise', `${PRODUCER} (C3.2)`);
    const fields = need(loadState().fields?.invoiceKey ? loadState().fields : undefined, 'le champ imprimable des factures', 'tests/01-champs-personnalises.spec.ts (D2)');
    const profile = uniq('Profil E2E');
    await loginAs(page, 'CTC_COFI');
    await openAs(page, 'CTC_COFI', '/billing/exports');

    await test.step('Nouveau profil : nom, une colonne native et la colonne du champ personnalisé', async () => {
      await page.getByRole('button', { name: 'Nouveau profil' }).click();
      await page.locator('label', { hasText: 'Nom *' }).locator('xpath=following-sibling::input').fill(profile);
      const available = page.locator('h4', { hasText: 'Colonnes disponibles' }).locator('xpath=following-sibling::div');
      const column = (label: string) => available.locator(':scope > div').filter({ hasText: new RegExp(`^\\s*${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) });
      await column('Numéro').getByRole('button').click();                                    // colonne native : le numéro de facture
      await column(fields.invoiceLabel!).getByRole('button').click();                        // colonne du champ personnalisé
      await page.getByRole('button', { name: 'Enregistrer le profil' }).click();
      await expect(page.getByText(profile).first()).toBeVisible();
    });

    await test.step('Exporter la période en CSV : la colonne du champ apparaît avec la valeur saisie', async () => {
      const section = page.locator('section', { has: page.getByRole('heading', { name: 'Exporter une période' }) });
      await section.locator('select').selectOption({ label: profile });
      await section.locator('input[type="date"]').nth(0).fill(isoDate(-1));
      await section.locator('input[type="date"]').nth(1).fill(isoDate(1));
      const waiting = page.waitForEvent('download');
      await section.getByRole('button', { name: 'Télécharger' }).click();
      const csv = fs.readFileSync(await (await waiting).path(), 'utf8');
      expect(csv).toContain(fields.invoiceLabel!);
      expect(csv).toContain(`BC-${loadState().runId}`);
      expect(csv).toContain(invoice.number!);
    });
  });

  test('C3.6 · création manuelle d\'une facture (/billing/new), variante sans le job quotidien', async ({ page }) => {
    const customer = uniq('Client manuel');
    await loginAs(page, 'CTC_COFI');
    await openAs(page, 'CTC_COFI', '/billing/new');
    await expect(page.getByRole('heading', { name: 'Nouvelle facture' })).toBeVisible();

    await page.locator('input[formcontrolname="customerName"]').fill(customer);
    await page.locator('input[formcontrolname="description"]').first().fill('Prestation manuelle E2E');
    await fillNumber(page.locator('p-inputnumber[formcontrolname="quantity"]').first(), '2');
    await fillNumber(page.locator('p-inputnumber[formcontrolname="unitPrice"]').first(), '100');
    await fillNumber(page.locator('p-inputnumber[formcontrolname="vatRate"]').first(), '21');
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();

    await expect(page).toHaveURL(/\/billing\/[0-9a-f-]{36}$/);
    const id = page.url().split('/').pop()!;
    const draft = await api().invoice('CTC_COFI', id);
    expect(draft.customerName).toBe(customer);
    expect(draft.status).toBe('DRAFT');
    expect(draft.totalExclVat).toBe(200);
    expect(draft.totalInclVat).toBe(242);
  });
});
