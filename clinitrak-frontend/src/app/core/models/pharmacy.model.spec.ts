import { STOCK_STATUS_LABEL, STOCK_STATUS_OPTIONS, StockStatus } from './pharmacy.model';

describe('statuts de stock', () => {
  it('chaque option affiche un libellé français et envoie le code inchangé', () => {
    expect(STOCK_STATUS_OPTIONS.map(o => o.value)).toEqual(Object.values(StockStatus));
    const quarantine = STOCK_STATUS_OPTIONS.find(o => o.value === StockStatus.QUARANTINE)!;
    expect(quarantine.label).toBe('Quarantaine');
    for (const o of STOCK_STATUS_OPTIONS) {
      expect(o.label).toBe(STOCK_STATUS_LABEL[o.value]);
      expect(o.label).not.toBe(o.value);
    }
  });
});
