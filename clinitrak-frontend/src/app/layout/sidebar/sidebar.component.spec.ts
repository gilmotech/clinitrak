import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SystemRole } from '../../core/models/user.model';
import { clearAuthState, setAuthenticated } from '../../core/store/auth.store';
import { LayoutStateService } from '../layout-state.service';
import { SidebarComponent } from './sidebar.component';

function token(modules: string[]): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '');
  return `${b64({ alg: 'none' })}.${b64({ modules })}.sig`;
}

describe('SidebarComponent', () => {
  beforeEach(() => {
    setAuthenticated({ id: 'u', email: 'a@b.c', firstName: 'A', lastName: 'B', tenantId: 't', roles: [SystemRole.SUPER_ADMIN], displayName: 'A B' } as never,
      token(['CTC', 'ETHICS', 'PHARMACY', 'EXCHANGE', 'DOCUMENT', 'BILLING']), 'r');
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  });
  afterEach(() => clearAuthState());

  function create(dataCollect: string | null | 'error' = null) {
    const f = TestBed.createComponent(SidebarComponent);
    f.detectChanges();
    const req = TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/v1/tenant/links'));
    if (dataCollect === 'error') { req.flush({}, { status: 500, statusText: 'Erreur' }); } else { req.flush({ dataCollectUrl: dataCollect }); }
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }

  it('n\'a plus d\'entrée « Notifications » (la cloche de la barre du haut la remplace)', () => {
    expect(create().el.textContent).not.toContain('Notifications');
  });

  it('est bleu foncé (variables du layout), pleine hauteur, avec navigation défilante et pied collé en bas', () => {
    const aside = create().el.querySelector('aside')!;
    expect(aside.className).toContain('tw-bg-shell-sidebar');
    expect(aside.className).not.toMatch(/tw-bg-(white|slate|gray)/);
    expect(aside.innerHTML).not.toMatch(/#[0-9a-fA-F]{6}/);
    expect(aside.className).toContain('tw-h-screen');
    expect(aside.querySelector('nav')!.className).toContain('tw-overflow-y-auto');
    expect(aside.lastElementChild!.className).toContain('tw-flex-shrink-0');
  });

  it('se replie en gardant la version icônes', () => {
    const { f, el } = create();
    (el.querySelector('button[aria-label="Réduire le menu"]') as HTMLButtonElement).click();
    f.detectChanges();
    expect(el.querySelector('aside')!.className).toContain('md:tw-w-16');
    expect(el.querySelector('nav span')).toBeNull();
  });

  it('tiroir mobile : ouvert via le service, fermé par le fond', () => {
    const { f, el } = create();
    const layout = TestBed.inject(LayoutStateService);
    expect(el.querySelector('aside')!.className).toContain('-tw-translate-x-full');
    layout.toggleMobileMenu();
    f.detectChanges();
    expect(el.querySelector('aside')!.className).not.toContain('-tw-translate-x-full');
    (el.querySelector('[aria-hidden="true"]') as HTMLElement).click();
    f.detectChanges();
    expect(layout.mobileMenuOpen()).toBeFalse();
  });

  it('DataCollect : absent sans adresse, ou si le chargement échoue (le menu reste intact)', () => {
    expect(create(null).el.querySelector('[data-testid="datacollect"]')).toBeNull();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const { el } = create('error');
    expect(el.querySelector('[data-testid="datacollect"]')).toBeNull();
    expect(el.querySelectorAll('nav li').length).toBeGreaterThan(3);
  });

  it('DataCollect : lien externe dans un nouvel onglet, sans opener', () => {
    const a = create('https://dc.example.be').el.querySelector('[data-testid="datacollect"]') as HTMLAnchorElement;
    expect(a.getAttribute('href')).toBe('https://dc.example.be');
    expect(a.target).toBe('_blank');
    expect(a.rel).toBe('noopener noreferrer');
    expect(a.textContent).toContain('DataCollect');
  });
});
