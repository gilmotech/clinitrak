import { SYSTEM_ROLE_LABEL, SystemRole } from './user.model';

describe('rôles système', () => {
  it('CTC_COORDINATOR existe avec son libellé français', () => {
    expect(SystemRole.CTC_COORDINATOR).toBe('ROLE_CTC_COORDINATOR');
    expect(SYSTEM_ROLE_LABEL[SystemRole.CTC_COORDINATOR]).toBe("Coordinateur d'études (terrain)");
  });
  it('tous les rôles ont un libellé', () => {
    for (const r of Object.values(SystemRole)) expect(SYSTEM_ROLE_LABEL[r]).toBeTruthy();
  });
});
