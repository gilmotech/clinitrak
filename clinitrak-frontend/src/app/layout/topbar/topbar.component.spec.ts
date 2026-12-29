import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { clearAuthState, setAuthenticated } from '../../core/store/auth.store';
import { LayoutStateService } from '../layout-state.service';
import { TopbarComponent } from './topbar.component';

describe('TopbarComponent', () => {
  beforeEach(() => {
    setAuthenticated({ id: 'u', email: 'a@b.c', firstName: 'A', lastName: 'B', tenantId: 't', roles: ['ROLE_CTC_MANAGER'], displayName: 'A B' } as never, 'tok', 'r');
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()] });
  });
  afterEach(() => clearAuthState());

  it('est colorée via les variables du layout, sans couleur codée en dur ni fond blanc', () => {
    const f = TestBed.createComponent(TopbarComponent);
    f.detectChanges();
    const header = (f.nativeElement as HTMLElement).querySelector('header')!;
    expect(header.className).toContain('tw-bg-shell-topbar');
    expect(header.className).not.toContain('tw-bg-white');
    expect(header.innerHTML).not.toMatch(/#[0-9a-fA-F]{6}/);
  });

  it('le bouton menu (mobile) ouvre le tiroir et la déconnexion est nommée pour les lecteurs d\'écran', () => {
    const f = TestBed.createComponent(TopbarComponent);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    (el.querySelector('button[aria-label="Ouvrir le menu"]') as HTMLButtonElement).click();
    expect(TestBed.inject(LayoutStateService).mobileMenuOpen()).toBeTrue();
    expect(el.querySelector('button[aria-label="Déconnexion"]')).not.toBeNull();
  });
});
