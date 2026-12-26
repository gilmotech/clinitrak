import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DynamicFieldsComponent } from './dynamic-fields.component';
import { provideCustomObjectTypes } from '../../../core/custom-fields/custom-object-types';
import { FieldDefinition } from '../../../core/custom-fields/custom-fields.model';
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';

function def(p: Partial<FieldDefinition>): FieldDefinition {
  return { id: p.fieldKey ?? 'x', objectType: 'STUDY', fieldKey: 'k', label: 'K', type: 'TEXT', required: false, displayOrder: 0,
    systemField: false, active: true, sensitive: false, version: 1, ...p } as FieldDefinition;
}

describe('DynamicFieldsComponent', () => {
  let http: HttpTestingController;

  function create(defs: FieldDefinition[], values: Record<string, unknown> = {}, readonly = false) {
    const fixture = TestBed.createComponent(DynamicFieldsComponent);
    fixture.componentRef.setInput('objectType', 'STUDY');
    fixture.componentRef.setInput('values', values);
    fixture.componentRef.setInput('readonly', readonly);
    fixture.detectChanges();
    http.expectOne(r => r.url.endsWith('/v1/studies/field-definitions')).flush(defs);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DynamicFieldsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        provideCustomObjectTypes({ objectType: 'STUDY', title: 'Études', definitionsPath: '/v1/studies/field-definitions' })],
    });
    http = TestBed.inject(HttpTestingController);
    setAuthenticated({ id: 'u', email: 'a@b.c', firstName: 'A', lastName: 'B', tenantId: 't', roles: ['ROLE_CTC_PM'], displayName: 'A B' } as never, 't', 'r');
  });

  afterEach(() => clearAuthState());

  it('n’affiche que les champs ajoutés et actifs, triés ; les champs système et désactivés sont ignorés', () => {
    const f = create([def({ fieldKey: 'b', label: 'B', displayOrder: 2 }), def({ fieldKey: 'a', label: 'A', displayOrder: 1 }),
      def({ fieldKey: 'sys', label: 'Sys', systemField: true }), def({ fieldKey: 'off', label: 'Off', active: false })]);
    expect(f.componentInstance.fields().map(x => x.fieldKey)).toEqual(['a', 'b']);
    expect(f.nativeElement.textContent).not.toContain('Sys');
  });

  it('aucun champ défini : rien n’est affiché', () => {
    const f = create([]);
    expect(f.nativeElement.querySelector('label')).toBeNull();
  });

  it('saisie : la valeur remonte dans values, vider la supprime (null)', () => {
    const f = create([def({ fieldKey: 'note', label: 'Note' })]);
    f.componentInstance.set(f.componentInstance.fields()[0], 'bonjour');
    expect(f.componentInstance.values()).toEqual({ note: 'bonjour' });
    f.componentInstance.set(f.componentInstance.fields()[0], '');
    expect(f.componentInstance.values()).toEqual({ note: null });
  });

  it('champ obligatoire vide : erreur et validChange faux ; rempli : valide', () => {
    const f = create([def({ fieldKey: 'must', label: 'Must', required: true })]);
    const seen: boolean[] = [];
    f.componentInstance.validChange.subscribe(v => seen.push(v));
    f.detectChanges();
    expect(f.componentInstance.errors()['must']).toBe('Champ obligatoire');
    f.componentInstance.set(f.componentInstance.fields()[0], 'ok');
    f.detectChanges();
    expect(f.componentInstance.errors()).toEqual({});
    expect(seen[seen.length - 1]).toBeTrue();
  });

  it('choix multiples : cocher / décocher, tout décocher = null', () => {
    const f = create([def({ fieldKey: 'tags', type: 'MULTI_SELECT', choices: ['a', 'b'] })]);
    const field = f.componentInstance.fields()[0];
    f.componentInstance.toggle(field, 'a');
    f.componentInstance.toggle(field, 'b');
    expect(f.componentInstance.values()['tags']).toEqual(['a', 'b']);
    f.componentInstance.toggle(field, 'a');
    f.componentInstance.toggle(field, 'b');
    expect(f.componentInstance.values()['tags']).toBeNull();
  });

  it('lecture seule : valeurs affichées, booléen en Oui/Non, vide en tiret', () => {
    const f = create([def({ fieldKey: 'ok', label: 'Ok', type: 'BOOLEAN' }), def({ fieldKey: 'empty', label: 'Vide', displayOrder: 2 })],
      { ok: true }, true);
    const text = f.nativeElement.textContent;
    expect(text).toContain('Oui');
    expect(text).toContain('—');
    expect(f.nativeElement.querySelector('input')).toBeNull();
  });

  it('champ réservé à un autre rôle en écriture : affiché en lecture seule et non validé', () => {
    const f = create([def({ fieldKey: 'fin', label: 'Fin', required: true, writeRoles: ['ROLE_CTC_COFI'] })], { fin: 'x' });
    expect(f.componentInstance.writable(f.componentInstance.fields()[0])).toBeFalse();
    expect(f.componentInstance.errors()).toEqual({});
    expect(f.nativeElement.querySelector('input')).toBeNull();
  });

  it('erreur de chargement : aucun champ, aucune exception', () => {
    const fixture = TestBed.createComponent(DynamicFieldsComponent);
    fixture.componentRef.setInput('objectType', 'STUDY');
    fixture.detectChanges();
    http.expectOne(r => r.url.endsWith('/v1/studies/field-definitions')).flush('x', { status: 500, statusText: 'KO' });
    expect(fixture.componentInstance.fields()).toEqual([]);
  });

  it('définitions fournies (portail externe) : aucune requête, writable du serveur respecté', () => {
    const fixture = TestBed.createComponent(DynamicFieldsComponent);
    fixture.componentRef.setInput('objectType', 'STUDY');
    fixture.componentRef.setInput('definitions', [
      { fieldKey: 'a', label: 'A', type: 'TEXT', required: false, displayOrder: 1, sensitive: false, version: 1, writable: true },
      { fieldKey: 'b', label: 'B', type: 'TEXT', required: false, displayOrder: 2, sensitive: false, version: 1, writable: false },
    ]);
    fixture.componentRef.setInput('values', { b: 'lu' });
    fixture.detectChanges();
    http.expectNone(r => r.url.includes('field-definitions'));
    expect(fixture.componentInstance.fields().map(x => x.fieldKey)).toEqual(['a', 'b']);
    expect(fixture.componentInstance.writable(fixture.componentInstance.fields()[0])).toBeTrue();
    expect(fixture.componentInstance.writable(fixture.componentInstance.fields()[1])).toBeFalse();
    expect(fixture.nativeElement.querySelector('[data-field="b"]').textContent).toContain('lu');
  });
});
