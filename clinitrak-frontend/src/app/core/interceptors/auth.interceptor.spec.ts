import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { clearAuthState, setAuthenticated } from '../store/auth.store';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  let auth: jasmine.SpyObj<AuthService>;

  beforeEach(() => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['getStoredAccessToken', 'refreshToken', 'logout']);
    auth.getStoredAccessToken.and.returnValue('internal-token');
    auth.refreshToken.and.returnValue(of({ accessToken: 'new', refreshToken: 'r', tokenType: 'Bearer', expiresIn: 1, user: {} as never }));
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(), { provide: AuthService, useValue: auth }],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
    setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [], displayName: '' } as never, 'internal-token', 'r');
  });

  afterEach(() => { ctrl.verify(); clearAuthState(); });

  it('ajoute le jeton interne à une requête sans en-tête Authorization', () => {
    http.get('/api/v1/studies').subscribe();
    const r = ctrl.expectOne('/api/v1/studies');
    expect(r.request.headers.get('Authorization')).toBe('Bearer internal-token');
    r.flush([]);
  });

  it('laisse inchangée une requête qui porte déjà un Authorization (jeton externe)', () => {
    http.get('/api/v1/exchange/requests', { headers: { Authorization: 'Bearer external-token' } }).subscribe();
    const r = ctrl.expectOne('/api/v1/exchange/requests');
    expect(r.request.headers.get('Authorization')).toBe('Bearer external-token');
    r.flush([]);
  });

  it('un 401 d\'une requête portail ne lance ni refresh ni déconnexion internes', () => {
    let status = 0;
    http.get('/api/v1/exchange/requests', { headers: { Authorization: 'Bearer external-token' } }).subscribe({ error: e => (status = e.status) });
    ctrl.expectOne('/api/v1/exchange/requests').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(status).toBe(401);
    expect(auth.refreshToken).not.toHaveBeenCalled();
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it('les appels publics du portail (login) ne reçoivent pas le jeton interne et ne déclenchent rien sur 401', () => {
    http.post('/api/v1/exchange/auth/login', {}).subscribe({ error: () => undefined });
    const r = ctrl.expectOne('/api/v1/exchange/auth/login');
    expect(r.request.headers.has('Authorization')).toBeFalse();
    r.flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.refreshToken).not.toHaveBeenCalled();
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it('un 401 d\'une requête interne tente toujours le refresh puis rejoue avec le nouveau jeton', () => {
    http.get('/api/v1/studies').subscribe();
    ctrl.expectOne('/api/v1/studies').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.refreshToken).toHaveBeenCalled();
    const retry = ctrl.expectOne('/api/v1/studies');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new');
    retry.flush([]);
  });
});
