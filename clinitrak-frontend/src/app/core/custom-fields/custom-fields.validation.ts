import { FieldDefinition } from './custom-fields.model';

/** @returns vrai si la valeur est considérée comme absente (null, vide, liste vide) */
export function isEmptyValue(value: unknown): boolean {
  return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
}

/**
 * Valide une valeur saisie contre sa définition (miroir de la validation serveur, pour guider la saisie ; le serveur fait foi).
 *
 * @param def   définition du champ
 * @param value valeur saisie
 * @returns le motif d'invalidité (sans écho de la valeur), ou null si valide
 */
export function validateFieldValue(def: FieldDefinition, value: unknown): string | null {
  if (isEmptyValue(value)) {
    return def.required && def.type !== 'BOOLEAN' ? 'Champ obligatoire' : null;
  }
  const rules = def.rules ?? {};
  switch (def.type) {
    case 'TEXT':
    case 'LONG_TEXT': {
      const s = String(value);
      if (rules.minLength != null && s.length < rules.minLength) {
        return `Au moins ${rules.minLength} caractères`;
      }
      const max = rules.maxLength ?? (def.type === 'TEXT' ? 255 : 10000);
      if (s.length > max) {
        return `Au plus ${max} caractères`;
      }
      if (rules.pattern && !matchesWhole(rules.pattern, s)) {
        return 'Format invalide';
      }
      return null;
    }
    case 'NUMBER': {
      const n = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
      if (!Number.isFinite(n)) {
        return 'Nombre invalide';
      }
      if (rules.min != null && n < rules.min) {
        return `Au moins ${rules.min}`;
      }
      if (rules.max != null && n > rules.max) {
        return `Au plus ${rules.max}`;
      }
      return null;
    }
    case 'DATE':
      return /^\d{4}-\d{2}-\d{2}$/.test(String(value)) && !Number.isNaN(Date.parse(String(value))) ? null : 'Date invalide';
    case 'BOOLEAN':
      return typeof value === 'boolean' ? null : 'Valeur invalide';
    case 'SELECT':
      return (def.choices ?? []).includes(String(value)) ? null : 'Choix invalide';
    case 'MULTI_SELECT':
      return Array.isArray(value) && value.every(v => (def.choices ?? []).includes(String(v))) ? null : 'Choix invalide';
    default:
      return null;
  }
}

/** Expression régulière appliquée à la chaîne entière (comme `Matcher.matches` côté serveur) ; une expression illisible n'invalide pas la saisie. */
function matchesWhole(pattern: string, s: string): boolean {
  try {
    return new RegExp(`^(?:${pattern})$`).test(s);
  } catch {
    return true;
  }
}
