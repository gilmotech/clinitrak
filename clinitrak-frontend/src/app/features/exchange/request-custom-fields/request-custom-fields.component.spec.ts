import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RequestCustomFieldsComponent } from './request-custom-fields.component';
import { ExchangeStatus } from '../../../core/models/exchange.model';
import { EXCHANGE_CUSTOM_OBJECTS } from '../exchange.custom-objects';
import { provideCustomObjectTypes } from '../../../core/custom-fields/custom-object-types';

const DEFS = [{ fieldKey: 'budget', label: 'Budget', type: 'NUMBER', required: false, displayOrder: 1, sensitive: false, version: 1, writable: true }];

describe('RequestCustomFieldsComponent (portail)', () => {
  let http: HttpTestingController;

  function create(status: ExchangeStatus, defs: unknown[] = DEFS) {
    const f = TestBed.createComponent(RequestCustomFieldsComponent);
    f.componentRef.setInput('requestId', 'r1');
    f.componentRef.setInput('status', status);
    f.detectChanges();
    http.expectOne(r => r.url.endsWith('/requests/custom-field-definitions')).flush(defs);
    if (defs.length > 0) {
      http.expectOne(r => r.url.endsWith('/requests/r1/custom-values')).flush({ budget: 5 });
    }
    f.detectChanges();
    return f;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RequestCustomFieldsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideCustomObjectTypes(...EXCHANGE_CUSTOM_OBJECTS)],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('aucun champ ouvert à ce rôle : rien affiché et aucune lecture de valeurs', () => {
    const f = create(ExchangeStatus.DRAFT, []);
    expect(f.nativeElement.querySelector('section')).toBeNull();
  });

  it('brouillon : champs saisissables, enregistrement par PUT custom-values', () => {
    const f = create(ExchangeStatus.DRAFT);
    expect(f.nativeElement.querySelector('app-dynamic-fields input')).not.toBeNull();
    f.componentInstance.values.set({ budget: 9 });
    f.componentInstance.save();
    const req = http.expectOne(r => r.method === 'PUT' && r.url.endsWith('/requests/r1/custom-values'));
    expect(req.request.body).toEqual({ customFields: { budget: 9 } });
    req.flush({ budget: 9 });
    expect(f.componentInstance.saved()).toBeTrue();
  });

  it('demande soumise : lecture seule, pas de bouton', () => {
    const f = create(ExchangeStatus.SUBMITTED);
    expect(f.nativeElement.querySelector('button')).toBeNull();
    expect(f.nativeElement.querySelector('app-dynamic-fields input')).toBeNull();
    expect(f.nativeElement.textContent).toContain('5');
  });

  it('informations demandées : modifiable ; 409 du serveur affiché', () => {
    const f = create(ExchangeStatus.MORE_INFO);
    expect(f.componentInstance.editable()).toBeTrue();
    f.componentInstance.save();
    http.expectOne(r => r.method === 'PUT').flush({ detail: 'Demande verrouillée' }, { status: 409, statusText: 'Conflict' });
    expect(f.componentInstance.error()).toBe('Demande verrouillée');
  });
});
