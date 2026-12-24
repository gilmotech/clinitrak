import { authState, clearAuthState, hasAnyRole, hasRole, isAuthenticated, setAuthenticated } from './auth.store';
import { SystemRole } from '../models/user.model';

describe('auth.store', () => {
  const user = {
    id: 'u1', email: 'a@b.test', firstName: 'A', lastName: 'B', tenantId: 't',
    roles: [SystemRole.PHARMACIST], displayName: 'A B',
  };

  afterEach(() => clearAuthState());

  it('démarre déconnecté', () => {
    expect(isAuthenticated()).toBeFalse();
    expect(authState().user).toBeNull();
  });

  it('expose les rôles après connexion', () => {
    setAuthenticated(user, 'access', 'refresh');
    expect(isAuthenticated()).toBeTrue();
    expect(hasRole(SystemRole.PHARMACIST)()).toBeTrue();
    expect(hasAnyRole(SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN)()).toBeFalse();
  });

  it('efface l’état à la déconnexion', () => {
    setAuthenticated(user, 'access', 'refresh');
    clearAuthState();
    expect(isAuthenticated()).toBeFalse();
  });
});
