import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { moduleGuard } from './module.guard';
import { clearAuthState, setAuthenticated } from '../store/auth.store';
import { ModuleCode } from '../models/user.model';

function token(modules: string[]): string {
  return 'h.' + btoa(JSON.stringify({ modules })) + '.s';
}

describe('moduleGuard', () => {
  const run = (module?: ModuleCode) => {
    const route = { data: module ? { module } : {} } as unknown as ActivatedRouteSnapshot;
    return TestBed.runInInjectionContext(() => moduleGuard(route, {} as RouterStateSnapshot));
  };
  const login = (modules: string[]) =>
    setAuthenticated({ id: '1', email: 'x@y.test', firstName: '', lastName: '', tenantId: 't', roles: [], displayName: '' }, token(modules), 'r');

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));
  afterEach(() => clearAuthState());

  it('laisse passer quand le module est souscrit', () => {
    login(['PHARMACY']);
    expect(run(ModuleCode.PHARMACY)).toBeTrue();
  });

  it('laisse passer une route sans module (socle)', () => {
    login([]);
    expect(run()).toBeTrue();
  });

  it('redirige vers /forbidden en nommant le module absent', () => {
    login(['CTC']);
    const res = run(ModuleCode.BILLING) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(res)).toBe('/forbidden?module=BILLING');
  });

  it('un sous-module absent est refusé même si CTC l\'est', () => {
    login(['CTC']);
    expect(run(ModuleCode.CTC_FINANCE) instanceof UrlTree).toBeTrue();
  });

  it('renvoie vers la connexion sans session', () => {
    const res = run(ModuleCode.CTC) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(res)).toBe('/auth/login');
  });
});
