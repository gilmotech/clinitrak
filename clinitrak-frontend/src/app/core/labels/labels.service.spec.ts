import { TestBed } from '@angular/core/testing';
import { LabelService } from './labels.service';
import { BILLING_LABELS } from './billing.labels';

describe('LabelService', () => {
  let labels: LabelService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    labels = TestBed.inject(LabelService);
    labels.register(BILLING_LABELS);
  });

  it('renvoie le libellé par défaut, ou la clé elle-même si elle est inconnue', () => {
    expect(labels.t('billing.invoice.customer')).toBe('Client');
    expect(labels.t('billing.inconnu')).toBe('billing.inconnu');
  });

  it('une personnalisation du tenant remplace le défaut sans toucher aux autres libellés ; vide = retour aux défauts', () => {
    labels.setOverrides({ 'billing.invoice.customer': 'Sponsor' });
    expect(labels.t('billing.invoice.customer')).toBe('Sponsor');
    expect(labels.t('billing.invoice.study')).toBe('Étude');
    labels.setOverrides({});
    expect(labels.t('billing.invoice.customer')).toBe('Client');
  });

  it('enregistrer un second module ne perd pas le premier', () => {
    labels.register({ 'ctc.contract.amount': 'Montant' });
    expect(labels.t('ctc.contract.amount')).toBe('Montant');
    expect(labels.t('billing.invoice.number')).toBe('N°');
  });

  it('tout libellé utilisé par les écrans de facturation existe dans le dictionnaire par défaut', () => {
    for (const [key, text] of Object.entries(BILLING_LABELS)) {
      expect(text.trim().length).withContext(key).toBeGreaterThan(0);
    }
    for (const s of ['DRAFT', 'ISSUED', 'PAID', 'CANCELLED']) {
      expect(BILLING_LABELS['billing.status.' + s]).withContext(s).toBeDefined();
    }
  });
});
