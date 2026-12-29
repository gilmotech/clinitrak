import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { clearAuthState, setAuthenticated } from '../../core/store/auth.store';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent : tuiles selon les modules souscrits', () => {
  afterEach(() => clearAuthState());

  function titles(modules: string[]): string[] {
    const token = 'h.' + btoa(JSON.stringify({ modules })) + '.s';
    setAuthenticated({ id: '1', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: ['ROLE_SUPER_ADMIN'], displayName: '' }, token, 'r');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideNoopAnimations()] });
    const f = TestBed.createComponent(DashboardComponent);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (f.componentInstance as any).visibleCards().map((c: { title: string }) => c.title);
  }

  it('masque les tuiles des modules absents', () => {
    const t = titles(['PHARMACY']);
    expect(t).toContain('Pharmacie');
    expect(t).not.toContain('Facturation');
    expect(t).not.toContain('Documents');
    expect(t.some(x => x.startsWith('Études'))).toBeFalse();
  });

  it('affiche tout avec tous les modules', () => {
    expect(titles(['CTC', 'ETHICS', 'PHARMACY', 'EXCHANGE', 'DOCUMENT', 'BILLING']).length).toBeGreaterThanOrEqual(7);
  });
});
