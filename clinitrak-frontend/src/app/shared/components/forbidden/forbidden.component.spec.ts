import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { ForbiddenComponent } from './forbidden.component';

describe('ForbiddenComponent', () => {
  function render(module?: string): HTMLElement {
    TestBed.configureTestingModule({
      providers: [provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(module ? { module } : {}) } } }],
    });
    const f = TestBed.createComponent(ForbiddenComponent);
    f.detectChanges();
    return f.nativeElement;
  }

  it('nomme le module non souscrit', () => {
    const el = render('PHARMACY');
    expect(el.querySelector('[data-testid="module-message"]')?.textContent).toContain('« Pharmacie » n\'est pas inclus');
  });

  it('message générique pour un refus de rôle', () => {
    const el = render();
    expect(el.querySelector('[data-testid="module-message"]')).toBeNull();
    expect(el.textContent).toContain('permissions nécessaires');
  });
});
