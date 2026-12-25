import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { CtcService } from './ctc.service';
import { EthicsService } from './ethics.service';
import { StudyService } from './study.service';

describe('Exports Excel (appels HTTP)', () => {
  let http: HttpTestingController;
  const api = environment.apiBaseUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('la liste des études envoie customKey et customValue', () => {
    TestBed.inject(StudyService).searchStudies({ customKey: 'k', customValue: 'v', page: 1, size: 20 }).subscribe();
    const req = http.expectOne(r => r.url === `${api}/v1/studies`);
    expect(req.request.params.get('customKey')).toBe('k');
    expect(req.request.params.get('customValue')).toBe('v');
    req.flush({ content: [], totalElements: 0 });
  });

  it('exportStudies appelle /export en blob avec les critères mais sans pagination ni tri', () => {
    TestBed.inject(StudyService).exportStudies({ status: undefined, titleKeyword: 'abc', customKey: 'k', customValue: 'v', page: 2, size: 50, sort: 'title,asc' }).subscribe();
    const req = http.expectOne(r => r.url === `${api}/v1/studies/export`);
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    expect(req.request.params.get('titleKeyword')).toBe('abc');
    expect(req.request.params.get('customKey')).toBe('k');
    expect(req.request.params.get('customValue')).toBe('v');
    expect(req.request.params.has('page')).toBeFalse();
    expect(req.request.params.has('size')).toBeFalse();
    expect(req.request.params.has('sort')).toBeFalse();
    req.flush(new Blob(['x']));
  });

  it('exportReviews appelle /ethics/reviews/export en blob', () => {
    TestBed.inject(EthicsService).exportReviews().subscribe();
    const req = http.expectOne(`${api}/v1/ethics/reviews/export`);
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['x']));
  });

  it('exportSponsorStudies appelle /ctc/sponsor-studies/export en blob', () => {
    TestBed.inject(CtcService).exportSponsorStudies().subscribe();
    const req = http.expectOne(`${api}/v1/ctc/sponsor-studies/export`);
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['x']));
  });
});
