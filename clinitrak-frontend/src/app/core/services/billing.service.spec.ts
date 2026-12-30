import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BillingService } from './billing.service';
import { environment } from '../../../environments/environment';

describe('BillingService', () => {
  const base = `${environment.apiBaseUrl}/v1/billing/invoices`;
  let service: BillingService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BillingService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('search envoie page, taille et filtres renseignés seulement', () => {
    service.search(2, 20, 'ISSUED').subscribe();
    const req = http.expectOne(r => r.url === base);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('size')).toBe('20');
    expect(req.request.params.get('status')).toBe('ISSUED');
    expect(req.request.params.has('studyId')).toBeFalse();
    req.flush({ content: [], totalElements: 0, number: 2, size: 20 });
  });

  it('search sans statut ne l\'envoie pas', () => {
    service.search(0, 20, null, null).subscribe();
    const req = http.expectOne(r => r.url === base);
    expect(req.request.params.has('status')).toBeFalse();
    req.flush({ content: [], totalElements: 0, number: 0, size: 20 });
  });

  it('overdueCount appelle /overdue-count', () => {
    service.overdueCount().subscribe(r => expect(r.overdue).toBe(3));
    http.expectOne(`${base}/overdue-count`).flush({ overdue: 3 });
  });

  it('create, update et delete utilisent les bons verbes', () => {
    const body = { customerName: 'X', lines: [] };
    service.create(body).subscribe();
    const c = http.expectOne(base);
    expect(c.request.method).toBe('POST');
    expect(c.request.body).toEqual(body);
    c.flush({});

    service.update('a', body).subscribe();
    expect(http.expectOne(`${base}/a`).request.method).toBe('PUT');

    service.delete('a').subscribe();
    expect(http.expectOne(`${base}/a`).request.method).toBe('DELETE');
  });

  it('createFromContract poste sur /from-contract', () => {
    const body = { contractId: 'c', installments: 3, customerName: 'X', vatRate: 21 };
    service.createFromContract(body).subscribe();
    const req = http.expectOne(`${base}/from-contract`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
  });

  it('issue et pay envoient la date seulement si fournie', () => {
    service.issue('a').subscribe();
    expect(http.expectOne(`${base}/a/issue`).request.body).toEqual({});
    service.pay('a', '2026-05-01').subscribe();
    expect(http.expectOne(`${base}/a/pay`).request.body).toEqual({ date: '2026-05-01' });
  });

  it('cancel envoie le motif', () => {
    service.cancel('a', 'doublon').subscribe();
    const req = http.expectOne(`${base}/a/cancel`);
    expect(req.request.body).toEqual({ reason: 'doublon' });
  });
});
