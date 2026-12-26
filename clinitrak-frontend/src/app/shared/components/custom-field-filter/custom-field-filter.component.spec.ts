import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { CustomFieldsApiService } from '../../../core/custom-fields/custom-fields-api.service';
import { FieldDefinition } from '../../../core/custom-fields/custom-fields.model';
import { CustomValuesApiService } from '../../../core/custom-fields/custom-values-api.service';
import { CustomFieldFilterComponent, CustomFieldFilterResult, CustomFieldSelection } from './custom-field-filter.component';

const def = (fieldKey: string, over: Partial<FieldDefinition> = {}): FieldDefinition => ({
  id: fieldKey, objectType: 'DOCUMENT', fieldKey, label: fieldKey, type: 'TEXT', required: false, displayOrder: 1,
  systemField: false, active: true, ...over,
} as FieldDefinition);

describe('CustomFieldFilterComponent', () => {
  let defs: jasmine.SpyObj<CustomFieldsApiService>;
  let values: jasmine.SpyObj<CustomValuesApiService>;

  function create(supported = true, serverSide = false) {
    defs = jasmine.createSpyObj('CustomFieldsApiService', ['definitions']);
    values = jasmine.createSpyObj('CustomValuesApiService', ['supports', 'search']);
    values.supports.and.returnValue(supported);
    defs.definitions.and.returnValue(of([def('a'), def('sys', { systemField: true }), def('off', { active: false })]));
    TestBed.configureTestingModule({
      providers: [{ provide: CustomFieldsApiService, useValue: defs }, { provide: CustomValuesApiService, useValue: values }],
    });
    const fixture = TestBed.createComponent(CustomFieldFilterComponent);
    fixture.componentRef.setInput('objectType', 'DOCUMENT');
    fixture.componentRef.setInput('serverSide', serverSide);
    fixture.detectChanges();
    const emitted: (CustomFieldFilterResult | null)[] = [];
    fixture.componentInstance.filtered.subscribe(v => emitted.push(v));
    const selections: (CustomFieldSelection | null)[] = [];
    fixture.componentInstance.selection.subscribe(v => selections.push(v));
    return { c: fixture.componentInstance, emitted, selections };
  }

  it('ne propose que les champs actifs et non système', () => {
    const { c } = create();
    expect(c.fields().map(f => f.fieldKey)).toEqual(['a']);
  });

  it('ne charge rien si le type n a pas d API de valeurs', () => {
    const { c } = create(false);
    expect(c.fields()).toEqual([]);
    expect(defs.definitions).not.toHaveBeenCalled();
  });

  it('lit toutes les pages et émet les ids, puis null à l effacement', () => {
    const { c, emitted } = create();
    values.search.and.returnValues(
      of({ ids: ['1', '2'], page: 0, size: 100, hasMore: true }),
      of({ ids: ['3'], page: 1, size: 100, hasMore: false }));
    c.selectField('a');
    c.value.set('x');
    c.apply();
    expect(values.search).toHaveBeenCalledWith('DOCUMENT', 'a', 'x', 1, 100);
    expect(emitted).toEqual([{ ids: ['1', '2', '3'] }]);
    c.clear();
    expect(emitted[1]).toBeNull();
    expect(c.active()).toBeFalse();
  });

  it('signale une erreur sans émettre', () => {
    const { c, emitted } = create();
    values.search.and.returnValue(throwError(() => new Error('404')));
    c.selectField('a');
    c.value.set('x');
    c.apply();
    expect(c.error()).toBeTruthy();
    expect(emitted).toEqual([]);
  });

  it('émet aussi la sélection en mode ids', () => {
    const { c, selections } = create();
    values.search.and.returnValue(of({ ids: ['1'], page: 0, size: 100, hasMore: false }));
    c.selectField('a');
    c.value.set('x');
    c.apply();
    expect(selections).toEqual([{ key: 'a', value: 'x' }]);
  });

  it('en mode serveur n interroge pas la recherche et émet seulement la sélection', () => {
    const { c, emitted, selections } = create(true, true);
    c.selectField('a');
    c.value.set('x');
    c.apply();
    expect(values.search).not.toHaveBeenCalled();
    expect(emitted).toEqual([]);
    expect(selections).toEqual([{ key: 'a', value: 'x' }]);
    c.clear();
    expect(selections[1]).toBeNull();
    expect(emitted[0]).toBeNull();
  });
});
