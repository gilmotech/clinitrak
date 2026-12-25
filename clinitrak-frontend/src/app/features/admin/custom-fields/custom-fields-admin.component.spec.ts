import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { CustomFieldsAdminComponent, FieldDraft } from './custom-fields-admin.component';
import { CustomFieldsApiService } from '../../../core/custom-fields/custom-fields-api.service';
import { provideCustomObjectTypes } from '../../../core/custom-fields/custom-object-types';
import { FieldDefinition } from '../../../core/custom-fields/custom-fields.model';
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';
import { SystemRole } from '../../../core/models/user.model';

function def(p: Partial<FieldDefinition>): FieldDefinition {
  return { id: 'd1', objectType: 'STUDY', fieldKey: 'k', label: 'K', type: 'TEXT', required: false, displayOrder: 10,
    systemField: false, active: true, sensitive: false, printable: false, version: 1, ...p } as FieldDefinition;
}

describe('CustomFieldsAdminComponent', () => {
  let api: jasmine.SpyObj<CustomFieldsApiService>;

  function create(modules: string[], role = SystemRole.ADMIN_TENANT) {
    const payload = btoa(JSON.stringify({ modules }));
    setAuthenticated({ id: 'u', email: 'a@b.c', firstName: 'A', lastName: 'B', tenantId: 't', roles: [role], displayName: 'A B' } as never, `h.${payload}.s`, 'r');
    const f = TestBed.createComponent(CustomFieldsAdminComponent);
    f.detectChanges();
    return f.componentInstance;
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<CustomFieldsApiService>('CustomFieldsApiService', ['definitions', 'create', 'update', 'deactivate']);
    api.definitions.and.returnValue(of([def({ fieldKey: 'a', label: 'A', displayOrder: 20 }), def({ id: 'sys', fieldKey: 'title', systemField: true }),
      def({ id: 'd0', fieldKey: 'b', label: 'B', displayOrder: 5 })]));
    TestBed.configureTestingModule({
      imports: [CustomFieldsAdminComponent],
      providers: [{ provide: CustomFieldsApiService, useValue: api },
        provideCustomObjectTypes({ objectType: 'STUDY', title: 'Études', module: 'CTC', definitionsPath: '/x' },
          { objectType: 'DRUG', title: 'Médicaments', module: 'PHARMACY', definitionsPath: '/y' },
          { objectType: 'OTHER', title: 'Autre', definitionsPath: '/z' },
          { objectType: 'INVOICE', title: 'Factures', module: 'BILLING', definitionsPath: '/i', printable: true })],
    });
  });

  afterEach(() => clearAuthState());

  it('propose seulement les types dont le module est actif (ou sans module) ; champs natifs non listés, triés par ordre', () => {
    const c = create(['CTC', 'CUSTOM_FIELDS']);
    expect(c.types().map(t => t.objectType)).toEqual(['OTHER', 'STUDY']);
    expect(c.selected()).toBe('OTHER');
    expect(c.added().map(d => d.fieldKey)).toEqual(['b', 'a']);
  });

  it('sans l’option CUSTOM_FIELDS ou sans rôle administrateur : lecture seule', () => {
    expect(create(['CTC']).canWrite()).toBeFalse();
    clearAuthState();
    expect(create(['CTC', 'CUSTOM_FIELDS'], SystemRole.CTC_PM).canWrite()).toBeFalse();
    clearAuthState();
    expect(create(['CTC', 'CUSTOM_FIELDS']).canWrite()).toBeTrue();
  });

  it('validation du brouillon : libellé, clé, choix, expression régulière, bornes', () => {
    const c = create(['CTC', 'CUSTOM_FIELDS']);
    c.newField();
    const d = c.draft() as FieldDraft;
    expect(c.draftError(d)).toContain('libellé');
    d.label = 'Numéro';
    expect(c.draftError(d)).toContain('Clé technique');
    d.fieldKey = 'Bad Key';
    expect(c.draftError(d)).toContain('Clé technique');
    d.fieldKey = 'numero_interne';
    expect(c.draftError(d)).toBeNull();
    d.type = 'SELECT';
    d.choicesText = 'a\n a \n';
    expect(c.draftError(d)).toContain('deux choix');
    d.choicesText = 'a\nb\n\nb';
    expect(c.choices(d)).toEqual(['a', 'b']);
    expect(c.draftError(d)).toBeNull();
    d.type = 'TEXT';
    d.pattern = '(';
    expect(c.draftError(d)).toContain('expression régulière');
    d.pattern = '';
    d.minLength = 5; d.maxLength = 2;
    expect(c.draftError(d)).toContain('longueur');
  });

  it('création : envoie le type d’objet, la clé et les règles du type ; non sensible par défaut', () => {
    const c = create(['CTC', 'CUSTOM_FIELDS']);
    api.create.and.returnValue(of(def({})));
    c.newField();
    const d = c.draft() as FieldDraft;
    Object.assign(d, { label: ' Numéro ', fieldKey: 'numero', type: 'NUMBER', min: 1, max: 9, required: true });
    c.save();
    const body = api.create.calls.mostRecent().args[0];
    expect(body.objectType).toBe('OTHER');
    expect(body.label).toBe('Numéro');
    expect(body.rules).toEqual({ min: 1, max: 9 });
    expect(body.choices).toBeNull();
    expect(body.sensitive).toBeFalse();
    expect(c.message()).toBe('Champ enregistré');
  });

  it('création : le drapeau sensible coché est envoyé', () => {
    const c = create(['CTC', 'CUSTOM_FIELDS']);
    api.create.and.returnValue(of(def({})));
    c.newField();
    Object.assign(c.draft() as FieldDraft, { label: 'Diagnostic', fieldKey: 'diagnostic', sensitive: true, readRoles: ['ROLE_CTC_PM'] });
    c.save();
    expect(api.create.calls.mostRecent().args[0].sensitive).toBeTrue();
  });

  it('avertissement : champ sensible sans rôle de lecture explicite', () => {
    const c = create(['CTC', 'CUSTOM_FIELDS']);
    c.newField();
    const d = c.draft() as FieldDraft;
    expect(c.sensitiveWithoutReaders(d)).toBeFalse();
    d.sensitive = true;
    expect(c.sensitiveWithoutReaders(d)).toBeTrue();
    d.readRoles = ['ROLE_CTC_PM'];
    expect(c.sensitiveWithoutReaders(d)).toBeFalse();
  });

  it('liste : badge Sensible affiché pour un champ sensible', () => {
    api.definitions.and.returnValue(of([def({ fieldKey: 'a', label: 'Secret', sensitive: true })]));
    const payload = btoa(JSON.stringify({ modules: ['CUSTOM_FIELDS'] }));
    setAuthenticated({ id: 'u', email: 'a@b.c', firstName: 'A', lastName: 'B', tenantId: 't', roles: [SystemRole.ADMIN_TENANT], displayName: 'A B' } as never, `h.${payload}.s`, 'r');
    const f = TestBed.createComponent(CustomFieldsAdminComponent);
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Sensible');
  });

  it('modification : clé et type non renvoyés, drapeau sensible existant conservé', () => {
    const c = create(['CTC', 'CUSTOM_FIELDS']);
    api.update.and.returnValue(of(def({})));
    c.edit(def({ id: 'd9', sensitive: true, readRoles: ['ROLE_CTC_PM'] }));
    c.save();
    const [type, id, body] = api.update.calls.mostRecent().args;
    expect(type).toBe('OTHER');
    expect(id).toBe('d9');
    expect(body.sensitive).toBeTrue();
    expect(body.readRoles).toEqual(['ROLE_CTC_PM']);
    expect((body as unknown as Record<string, unknown>)['fieldKey']).toBeUndefined();
  });

  it('imprimable : case proposée seulement pour un type qui l\'utilise', () => {
    const c = create(['CTC', 'BILLING', 'CUSTOM_FIELDS']);
    expect(c.printableSupported()).toBeFalse();
    c.select('INVOICE');
    expect(c.printableSupported()).toBeTrue();
  });

  it('imprimable : cocher sensible décoche imprimable et inversement impossible', () => {
    const c = create(['CTC', 'BILLING', 'CUSTOM_FIELDS']);
    c.select('INVOICE');
    c.newField();
    const d = c.draft() as FieldDraft;
    c.setPrintable(d, true);
    expect(d.printable).toBeTrue();
    c.setSensitive(d, true);
    expect(d.printable).toBeFalse();
    c.setPrintable(d, true);
    expect(d.printable).toBeFalse();
  });

  it('imprimable : envoyé à la création pour une facture, jamais pour un autre type', () => {
    const c = create(['CTC', 'BILLING', 'CUSTOM_FIELDS']);
    api.create.and.returnValue(of(def({})));
    c.select('INVOICE');
    c.newField();
    Object.assign(c.draft() as FieldDraft, { label: 'Référence', fieldKey: 'reference', printable: true });
    c.save();
    expect(api.create.calls.mostRecent().args[0].printable).toBeTrue();
    c.select('OTHER');
    c.newField();
    Object.assign(c.draft() as FieldDraft, { label: 'Autre', fieldKey: 'autre', printable: true });
    c.save();
    expect(api.create.calls.mostRecent().args[0].printable).toBeFalse();
  });

  it('liste : badge Imprimable', () => {
    api.definitions.and.returnValue(of([def({ fieldKey: 'a', label: 'Réf', printable: true })]));
    const payload = btoa(JSON.stringify({ modules: ['CUSTOM_FIELDS'] }));
    setAuthenticated({ id: 'u', email: 'a@b.c', firstName: 'A', lastName: 'B', tenantId: 't', roles: [SystemRole.ADMIN_TENANT], displayName: 'A B' } as never, `h.${payload}.s`, 'r');
    const f = TestBed.createComponent(CustomFieldsAdminComponent);
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Imprimable');
  });

  it('erreur serveur : message affiché, brouillon conservé', () => {
    const c = create(['CTC', 'CUSTOM_FIELDS']);
    api.create.and.returnValue(throwError(() => ({ error: { detail: 'Un champ avec cette clé existe déjà' } })));
    c.newField();
    Object.assign(c.draft() as FieldDraft, { label: 'X', fieldKey: 'xx' });
    c.save();
    expect(c.isError()).toBeTrue();
    expect(c.message()).toContain('existe déjà');
    expect(c.draft()).not.toBeNull();
    expect(c.busy()).toBeFalse();
  });

  it('désactivation : confirmation demandée', () => {
    const c = create(['CTC', 'CUSTOM_FIELDS']);
    spyOn(window, 'confirm').and.returnValue(false);
    c.deactivate(def({}));
    expect(api.deactivate).not.toHaveBeenCalled();
    (window.confirm as jasmine.Spy).and.returnValue(true);
    api.deactivate.and.returnValue(of(undefined));
    c.deactivate(def({}));
    expect(api.deactivate).toHaveBeenCalledWith('OTHER', 'd1');
  });
});
