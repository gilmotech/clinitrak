import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { EmailVerificationComponent } from './email-verification.component';

describe('EmailVerificationComponent', () => {
  let http: HttpTestingController;

  function setup(token: string | null): ComponentFixture<EmailVerificationComponent> {
    TestBed.configureTestingModule({
      imports: [EmailVerificationComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(token ? { token } : {}) } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(EmailVerificationComponent);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => http.verify());

  it('appelle GET /auth/verify/{token} et affiche le succès avec un lien vers la connexion', () => {
    const fixture = setup('abc-123');
    const req = http.expectOne('/api/v1/exchange/auth/verify/abc-123');
    expect(req.request.method).toBe('GET');
    req.flush({ id: 'u1', verifiedEmail: true });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Adresse e-mail vérifiée');
    const link = el.querySelector('a[href="/exchange/login"]');
    expect(link?.textContent).toContain('Se connecter');
  });

  it('affiche un échec clair et le renvoi quand le jeton est invalide (404)', () => {
    const fixture = setup('vieux');
    http.expectOne('/api/v1/exchange/auth/verify/vieux').flush({ detail: 'x' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="verify-failure"]')?.textContent).toContain('invalide ou expiré');
    expect(el.textContent).toContain('Renvoyer l\'e-mail de vérification');
  });

  it('sans jeton : aucun appel HTTP, message de lien incomplet', () => {
    const fixture = setup(null);
    http.expectNone(() => true);
    expect(fixture.nativeElement.querySelector('[data-testid="verify-failure"]')?.textContent).toContain('incomplet');
  });

  it('le renvoi appelle POST /auth/resend-verification avec l\'adresse et affiche le message neutre', () => {
    const fixture = setup(null);
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type=email]');
    input.value = 'sponsor@firme.be';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const req = http.expectOne('/api/v1/exchange/auth/resend-verification');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'sponsor@firme.be' });
    req.flush({ message: 'ok' }, { status: 202, statusText: 'Accepted' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="resend-done"]')?.textContent).toContain('nouvel e-mail');
  });
});
