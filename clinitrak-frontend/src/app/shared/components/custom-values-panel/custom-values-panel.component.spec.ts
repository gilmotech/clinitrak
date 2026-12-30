import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideCustomObjectTypes } from '../../../core/custom-fields/custom-object-types';
import { CustomValuesPanelComponent } from './custom-values-panel.component';

const DEF = { id: '1', objectType: 'INVOICE', fieldKey: 'po_number', label: 'N° bon de commande', type: 'TEXT', required: false,
  choices: [], rules: {}, displayOrder: 1, systemField: false, active: true, readRoles: [], writeRoles: [], sensitive: false, version: 1 };

describe('CustomValuesPanelComponent', () => {
  let fixture: ComponentFixture<CustomValuesPanelComponent>;
  let http: HttpTestingController;

  function create(type: string, editable = true): void {
    fixture = TestBed.createComponent(CustomValuesPanelComponent);
    fixture.componentRef.setInput('objectType', type);
    fixture.componentRef.setInput('objectId', 'abc');
    fixture.componentRef.setInput('editable', editable);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CustomValuesPanelComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        provideCustomObjectTypes(
          { objectType: 'INVOICE', title: 'Factures', definitionsPath: '/v1/billing/field-definitions', valuesPath: '/v1/billing/custom-values' },
          { objectType: 'OLD', title: 'Ancien', definitionsPath: '/v1/x/field-definitions' })],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('ne fait aucune requête pour un type sans API de valeurs', () => {
    create('OLD');
    expect(fixture.nativeElement.querySelector('section')).toBeNull();
  });

  it('reste masqué si aucun champ n’est défini', () => {
    create('INVOICE');
    http.expectOne(r => r.url.endsWith('/v1/billing/field-definitions')).flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('section')).toBeNull();
  });

  it('affiche les champs, charge les valeurs et enregistre', () => {
    create('INVOICE');
    http.expectOne(r => r.url.endsWith('/v1/billing/field-definitions')).flush([DEF]);
    http.expectOne(r => r.url.endsWith('/v1/billing/custom-values/INVOICE/abc') && r.method === 'GET').flush({ po_number: 'PO-1' });
    fixture.detectChanges();
    http.expectOne(r => r.url.endsWith('/v1/billing/field-definitions')).flush([DEF]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('N° bon de commande');
    fixture.componentInstance.values.set({ po_number: 'PO-2' });
    fixture.componentInstance.save();
    const put = http.expectOne(r => r.method === 'PUT');
    expect(put.request.body).toEqual({ customFields: { po_number: 'PO-2' } });
    put.flush({ po_number: 'PO-2' });
    expect(fixture.componentInstance.saved()).toBeTrue();
  });

  it('affiche le motif du refus du serveur', () => {
    create('INVOICE');
    http.expectOne(r => r.url.endsWith('/v1/billing/field-definitions')).flush([DEF]);
    http.expectOne(r => r.method === 'GET').flush({});
    fixture.detectChanges();
    http.expectOne(r => r.url.endsWith('/v1/billing/field-definitions')).flush([DEF]);
    fixture.componentInstance.save();
    http.expectOne(r => r.method === 'PUT').flush({ detail: 'Cet objet n’est plus modifiable dans son état actuel' }, { status: 409, statusText: 'Conflict' });
    expect(fixture.componentInstance.error()).toContain('plus modifiable');
  });
});
