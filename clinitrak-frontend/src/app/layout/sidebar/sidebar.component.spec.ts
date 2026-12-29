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
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });
  afterEach(() => clearAuthState());

  function create() {
    const f = TestBed.createComponent(SidebarComponent);
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }

  it('n\'a plus d\'entrée « Notifications » (la cloche de la barre du haut la remplace)', () => {
    expect(create().el.textContent).not.toContain('Notifications');
  });

  it('est clair, pleine hauteur, avec navigation défilante et pied collé en bas', () => {
    const aside = create().el.querySelector('aside')!;
    expect(aside.className).toContain('tw-bg-white');
    expect(aside.className).not.toMatch(/(^|\s)tw-bg-slate-900/);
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
});
