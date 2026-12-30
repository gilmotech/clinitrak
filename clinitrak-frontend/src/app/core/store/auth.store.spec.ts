import { activeModules, clearAuthState, extractModules, hasModule, setAuthenticated, updateAccessToken } from './auth.store';

function token(payload: object): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64({ alg: 'EdDSA' })}.${b64(payload)}.sig`;
}

describe('auth.store modules', () => {
  const user = { id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [], displayName: '' };

  afterEach(() => clearAuthState());

  it('extractModules lit la claim et ignore les valeurs invalides', () => {
    expect(extractModules(token({ modules: ['CTC', 'BILLING'] }))).toEqual(['CTC', 'BILLING']);
    expect(extractModules(token({ modules: 'CTC' }))).toEqual([]);
    expect(extractModules(token({ modules: ['CTC', 1, null] }))).toEqual(['CTC']);
    expect(extractModules(token({}))).toEqual([]);
    expect(extractModules('pas-un-jwt')).toEqual([]);
    expect(extractModules(null)).toEqual([]);
  });

  it('hasModule suit le token, y compris après un refresh', () => {
    setAuthenticated(user, token({ modules: ['ETHICS'] }), 'r');
    expect(hasModule('ETHICS')).toBeTrue();
    expect(hasModule('BILLING')).toBeFalse();
    updateAccessToken(token({ modules: ['ETHICS', 'BILLING'] }));
    expect(hasModule('BILLING')).toBeTrue();
    expect(activeModules()).toEqual(['ETHICS', 'BILLING']);
  });

  it('aucun module après déconnexion', () => {
    setAuthenticated(user, token({ modules: ['CTC'] }), 'r');
    clearAuthState();
    expect(activeModules()).toEqual([]);
  });
});
