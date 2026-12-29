import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TenantLinksService } from './tenant-links.service';

describe('TenantLinksService', () => {
  let svc: TenantLinksService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(TenantLinksService);
    http = TestBed.inject(HttpTestingController);
  });

  it('charge l\'adresse dans le signal, et null si absente ou en erreur', () => {
    svc.load();
    http.expectOne(r => r.url.endsWith('/v1/tenant/links')).flush({ dataCollectUrl: 'https://dc.example.be' });
    expect(svc.dataCollectUrl()).toBe('https://dc.example.be');
    svc.load();
    http.expectOne(r => r.url.endsWith('/v1/tenant/links')).flush({}, { status: 500, statusText: 'x' });
    expect(svc.dataCollectUrl()).toBeNull();
  });

  it('enregistre, met le signal à jour, et envoie null pour une saisie vide', () => {
    svc.saveDataCollectUrl(' https://dc.example.be ').subscribe();
    const r = http.expectOne(x => x.method === 'PUT');
    expect(r.request.body).toEqual({ dataCollectUrl: 'https://dc.example.be' });
    r.flush({ dataCollectUrl: 'https://dc.example.be' });
    expect(svc.dataCollectUrl()).toBe('https://dc.example.be');
    svc.saveDataCollectUrl('   ').subscribe();
    const r2 = http.expectOne(x => x.method === 'PUT');
    expect(r2.request.body).toEqual({ dataCollectUrl: null });
    r2.flush({ dataCollectUrl: null });
    expect(svc.dataCollectUrl()).toBeNull();
  });
});
