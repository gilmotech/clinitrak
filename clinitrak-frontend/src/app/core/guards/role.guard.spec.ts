import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { roleGuard } from './role.guard';
import { clearAuthState, setAuthenticated } from '../store/auth.store';
import { SystemRole } from '../models/user.model';

describe('roleGuard', () => {
  const run = (roles: SystemRole[]) => {
    const route = { data: { roles } } as unknown as ActivatedRouteSnapshot;
    return TestBed.runInInjectionContext(() => roleGuard(route, {} as RouterStateSnapshot));
  };
  const login = (roles: SystemRole[]) =>
    setAuthenticated({ id: '1', email: 'x@y.test', firstName: 'X', lastName: 'Y', tenantId: 't', roles, displayName: 'X Y' }, 'a', 'r');

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));
  afterEach(() => clearAuthState());

  it('renvoie vers la connexion sans session', () => {
    const result = run([SystemRole.ADMIN_TENANT]) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/auth/login');
  });

  it('autorise un rôle requis', () => {
    login([SystemRole.ADMIN_TENANT]);
    expect(run([SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN])).toBeTrue();
  });

  it('renvoie vers /forbidden sans le rôle', () => {
    login([SystemRole.PHARMACIST]);
    const result = run([SystemRole.ADMIN_TENANT]) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/forbidden');
  });
});
