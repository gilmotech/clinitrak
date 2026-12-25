import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Route, RouterStateSnapshot, UrlTree } from '@angular/router';
import { roleGuard } from './core/guards/role.guard';
import { SystemRole } from './core/models/user.model';
import { clearAuthState, setAuthenticated } from './core/store/auth.store';
import { routes } from './app.routes';

/** Gardes de rôle des routes principales : alignées sur les @PreAuthorize des services. */
describe('app.routes gardes de rôle', () => {
  afterEach(() => clearAuthState());

  function route(path: string): Route {
    return routes.find(r => r.path === '')!.children!.find(c => c.path === path)!;
  }

  function allowed(path: string, role: SystemRole): boolean {
    setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [role], displayName: '' }, 'tok', 'r');
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const snap = { data: route(path).data } as unknown as ActivatedRouteSnapshot;
    const res = TestBed.runInInjectionContext(() => roleGuard(snap, {} as RouterStateSnapshot));
    return !(res instanceof UrlTree) && res === true;
  }

  it('CTC_MANAGER accède à /ctc', () => expect(allowed('ctc', SystemRole.CTC_MANAGER)).toBeTrue());
  it('un rôle sans lien avec le CTC est refoulé de /ctc', () => expect(allowed('ctc', SystemRole.PHARMACIST)).toBeFalse());

  it('/exchange-requests : CTC_MANAGER, CE_MEMBER et SUPER_ADMIN passent, ADMIN_TENANT et CE_SECRETARY non', () => {
    expect(allowed('exchange-requests', SystemRole.CTC_MANAGER)).toBeTrue();
    TestBed.resetTestingModule();
    expect(allowed('exchange-requests', SystemRole.CE_MEMBER)).toBeTrue();
    TestBed.resetTestingModule();
    expect(allowed('exchange-requests', SystemRole.SUPER_ADMIN)).toBeTrue();
    TestBed.resetTestingModule();
    expect(allowed('exchange-requests', SystemRole.ADMIN_TENANT)).toBeFalse();
    TestBed.resetTestingModule();
    expect(allowed('exchange-requests', SystemRole.CE_SECRETARY)).toBeFalse();
  });

  it('/exchange-requests exige le module EXCHANGE', () => {
    expect(route('exchange-requests').data?.['module']).toBe('EXCHANGE');
  });
});
