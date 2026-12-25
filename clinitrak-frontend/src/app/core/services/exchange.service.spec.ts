import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ExchangeService } from './exchange.service';

describe('ExchangeService (portail externe)', () => {
  let service: ExchangeService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.setItem(ExchangeService.TOKEN_KEY, 'jwt-ext');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ExchangeService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem(ExchangeService.TOKEN_KEY);
  });

  it('getMyRequests appelle GET /requests (et non /requests/my) avec le JWT externe', () => {
    service.getMyRequests().subscribe(r => expect(r.length).toBe(1));
    const req = http.expectOne('/api/v1/exchange/requests');
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('Authorization')).toBe('Bearer jwt-ext');
    req.flush([{ id: 'r1' }]);
  });

  it('verifyEmail appelle GET /auth/verify/{token}', () => {
    service.verifyEmail('t/1').subscribe();
    const req = http.expectOne('/api/v1/exchange/auth/verify/t%2F1');
    expect(req.request.method).toBe('GET');
    req.flush({});
  });

  it('resendVerification poste l\'adresse', () => {
    service.resendVerification('a@b.be').subscribe();
    const req = http.expectOne('/api/v1/exchange/auth/resend-verification');
    expect(req.request.body).toEqual({ email: 'a@b.be' });
    req.flush({ message: 'ok' });
  });

  it('submitRequest, getMessages et sendMessage ciblent les routes du contrôleur', () => {
    service.submitRequest('r1').subscribe();
    http.expectOne('/api/v1/exchange/requests/r1/submit').flush({});
    service.getMessages('r1').subscribe();
    http.expectOne('/api/v1/exchange/requests/r1/messages').flush([]);
    service.sendMessage('r1', 'bonjour').subscribe();
    const m = http.expectOne('/api/v1/exchange/requests/r1/messages');
    expect(m.request.body).toEqual({ content: 'bonjour' });
    m.flush({});
  });
});
