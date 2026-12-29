import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { clearAuthState, currentUser } from '../store/auth.store';
import { AuthService } from './auth.service';

/** Fabrique un jeton non signé (le front ne vérifie pas la signature). */
function token(claims: Record<string, unknown>): string {
  return `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600, ...claims }))}.s`;
}

describe('AuthService : identité après rechargement', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  const user = { id: 'u1', email: 'a@b.c', firstName: 'Marie', lastName: 'Dupont', tenantId: 't', roles: ['ROLE_CTC_MANAGER'], displayName: 'Marie Dupont' };

  beforeEach(() => {
    localStorage.clear();
    clearAuthState();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => { localStorage.clear(); clearAuthState(); });

  function loginAs(accessToken: string): void {
    auth.login({ email: 'a@b.c', password: 'x' } as never).subscribe();
    http.expectOne(r => r.url.endsWith('/auth/login')).flush({ accessToken, refreshToken: 'r', user });
  }

  it('retrouve le prénom et le nom après un rechargement (le jeton ne les porte pas)', () => {
    loginAs(token({ userId: 'u1', sub: 'a@b.c', tenantId: 't', roles: ['ROLE_CTC_MANAGER'] }));
    clearAuthState();
    auth.initFromStorage();
    expect(currentUser()?.firstName).toBe('Marie');
    expect(currentUser()?.displayName).toBe('Marie Dupont');
  });

  it('ignore une identité mémorisée pour un autre utilisateur', () => {
    loginAs(token({ userId: 'u1', sub: 'a@b.c', tenantId: 't', roles: [] }));
    localStorage.setItem('ct_access_token', token({ userId: 'u2', sub: 'x@y.z', tenantId: 't', roles: [] }));
    clearAuthState();
    auth.initFromStorage();
    expect(currentUser()?.firstName).toBe('');
  });

  it('la déconnexion locale efface l\'identité mémorisée', () => {
    loginAs(token({ userId: 'u1', sub: 'a@b.c', tenantId: 't', roles: [] }));
    expect(localStorage.getItem('ct_user')).not.toBeNull();
    auth.logout();
    http.match(() => true).forEach(r => r.flush({}));
    expect(localStorage.getItem('ct_user')).toBeNull();
  });
});
