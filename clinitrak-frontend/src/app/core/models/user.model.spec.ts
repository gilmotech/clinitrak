import { SYSTEM_ROLE_LABEL, SystemRole } from './user.model';

describe('SYSTEM_ROLE_LABEL', () => {
  it('donne un libellé français à chaque rôle, dont le coordinateur d\'études', () => {
    for (const role of Object.values(SystemRole)) {
      expect(SYSTEM_ROLE_LABEL[role]).toBeTruthy();
    }
    expect(SYSTEM_ROLE_LABEL[SystemRole.CTC_COORDINATOR]).toBe('Coordinateur d\'études (terrain)');
    expect(SYSTEM_ROLE_LABEL[SystemRole.CTC_MANAGER]).toBe('Responsable CTC');
  });
});
