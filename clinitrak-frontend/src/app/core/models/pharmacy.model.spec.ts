import { STOCK_STATUS_LABEL, StockStatus } from './pharmacy.model';

describe('STOCK_STATUS_LABEL', () => {
  it('donne un libellé français à chaque statut de stock', () => {
    for (const s of Object.values(StockStatus)) {
      expect(STOCK_STATUS_LABEL[s]).toBeTruthy();
      expect(STOCK_STATUS_LABEL[s]).not.toBe(s);
    }
    expect(STOCK_STATUS_LABEL[StockStatus.QUARANTINE]).toBe('Quarantaine');
    expect(STOCK_STATUS_LABEL[StockStatus.DISPENSED]).toBe('Dispensé');
  });
});
