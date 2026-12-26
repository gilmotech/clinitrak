import { canCreateInvoice, clearAuthState, setAuthenticated } from './auth.store';

/** JWT factice (signature non vérifiée côté client) portant la claim modules. */
function token(modules: string[]): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '');
  return `${b64({ alg: 'none' })}.${b64({ modules })}.sig`;
}

function login(role: string, modules: string[]): void {
  setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [role], displayName: '' } as never,
    token(modules), 'r');
}

describe('canCreateInvoice', () => {
  afterEach(() => clearAuthState());

  it('pharmacien avec le module BILLING : oui', () => {
    login('ROLE_PHARMACIST', ['PHARMACY', 'BILLING']);
    expect(canCreateInvoice()).toBeTrue();
  });

  it('pharmacien sans le module BILLING : non', () => {
    login('ROLE_PHARMACIST', ['PHARMACY']);
    expect(canCreateInvoice()).toBeFalse();
  });

  it('rôle sans lien avec la facturation, même avec le module : non', () => {
    login('ROLE_EXTERNAL', ['BILLING']);
    expect(canCreateInvoice()).toBeFalse();
  });

  it('CTC_MANAGER et CTC_COORDINATOR avec le module BILLING : oui', () => {
    login('ROLE_CTC_MANAGER', ['BILLING']);
    expect(canCreateInvoice()).toBeTrue();
    login('ROLE_CTC_COORDINATOR', ['BILLING']);
    expect(canCreateInvoice()).toBeTrue();
  });
});
