import { FieldDefinition } from './custom-fields.model';
import { validateFieldValue } from './custom-fields.validation';

const base: FieldDefinition = { id: '1', objectType: 'STUDY', fieldKey: 'k', label: 'K', type: 'TEXT', required: false, displayOrder: 0,
  systemField: false, active: true, sensitive: false, printable: false, version: 1 };
const d = (p: Partial<FieldDefinition>): FieldDefinition => ({ ...base, ...p });

describe('validateFieldValue', () => {
  it('obligatoire : vide refusé (sauf booléen), valeur acceptée', () => {
    expect(validateFieldValue(d({ required: true }), '')).toBe('Champ obligatoire');
    expect(validateFieldValue(d({ required: true }), null)).toBe('Champ obligatoire');
    expect(validateFieldValue(d({ required: true, type: 'MULTI_SELECT', choices: ['a'] }), [])).toBe('Champ obligatoire');
    expect(validateFieldValue(d({ required: true, type: 'BOOLEAN' }), null)).toBeNull();
    expect(validateFieldValue(d({ required: true }), 'x')).toBeNull();
    expect(validateFieldValue(d({}), '')).toBeNull();
  });

  it('texte : longueurs et motif sur la valeur entière, sans écho de la valeur', () => {
    const r = d({ rules: { minLength: 3, maxLength: 5, pattern: '[A-Z]+' } });
    expect(validateFieldValue(r, 'AB')).toBe('Au moins 3 caractères');
    expect(validateFieldValue(r, 'ABCDEF')).toBe('Au plus 5 caractères');
    expect(validateFieldValue(r, 'abc')).toBe('Format invalide');
    expect(validateFieldValue(r, 'ABC1')).toBe('Format invalide');
    expect(validateFieldValue(r, 'ABCD')).toBeNull();
    expect(validateFieldValue(d({ rules: { pattern: '(' } }), 'x')).toBeNull();   // motif illisible : le serveur tranche
  });

  it('nombre : bornes, virgule décimale, texte refusé', () => {
    const r = d({ type: 'NUMBER', rules: { min: 1, max: 10 } });
    expect(validateFieldValue(r, 0)).toBe('Au moins 1');
    expect(validateFieldValue(r, 11)).toBe('Au plus 10');
    expect(validateFieldValue(r, '2,5')).toBeNull();
    expect(validateFieldValue(r, 'abc')).toBe('Nombre invalide');
  });

  it('date, choix unique, choix multiples', () => {
    expect(validateFieldValue(d({ type: 'DATE' }), '2026-12-25')).toBeNull();
    expect(validateFieldValue(d({ type: 'DATE' }), '25/12/2026')).toBe('Date invalide');
    expect(validateFieldValue(d({ type: 'DATE' }), '2026-13-45')).toBe('Date invalide');
    expect(validateFieldValue(d({ type: 'SELECT', choices: ['a', 'b'] }), 'c')).toBe('Choix invalide');
    expect(validateFieldValue(d({ type: 'SELECT', choices: ['a', 'b'] }), 'a')).toBeNull();
    expect(validateFieldValue(d({ type: 'MULTI_SELECT', choices: ['a', 'b'] }), ['a', 'x'])).toBe('Choix invalide');
    expect(validateFieldValue(d({ type: 'MULTI_SELECT', choices: ['a', 'b'] }), ['a', 'b'])).toBeNull();
  });
});
