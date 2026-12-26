/** Types de données d'un champ configurable (identiques au backend `FieldType`). */
export type FieldType = 'TEXT' | 'LONG_TEXT' | 'NUMBER' | 'DATE' | 'BOOLEAN' | 'SELECT' | 'MULTI_SELECT';

/** Types proposés à la création, avec leur libellé. */
export const FIELD_TYPE_OPTIONS: { value: FieldType; label: string }[] = [
  { value: 'TEXT', label: 'Texte court' },
  { value: 'LONG_TEXT', label: 'Texte long' },
  { value: 'NUMBER', label: 'Nombre' },
  { value: 'DATE', label: 'Date' },
  { value: 'BOOLEAN', label: 'Oui / non' },
  { value: 'SELECT', label: 'Choix unique' },
  { value: 'MULTI_SELECT', label: 'Choix multiples' },
];

/** Contraintes de validation d'un champ (toutes optionnelles). */
export interface FieldRules {
  minLength?: number | null;
  maxLength?: number | null;
  min?: number | null;
  max?: number | null;
  /** Expression régulière appliquée à la valeur entière (texte). */
  pattern?: string | null;
}

/** Définition d'un champ renvoyée par `GET …/field-definitions`. */
export interface FieldDefinition {
  id: string;
  objectType: string;
  fieldKey: string;
  label: string;
  helpText?: string | null;
  type: FieldType;
  required: boolean;
  choices?: string[] | null;
  rules?: FieldRules | null;
  displayOrder: number;
  /** Champ natif de l'objet (colonne) : réglage du libellé seulement, absent des champs dynamiques. */
  systemField: boolean;
  active: boolean;
  readRoles?: string[] | null;
  writeRoles?: string[] | null;
  sensitive: boolean;
  /** Le champ figure dans le bloc « Informations complémentaires » des PDF et e-mails (jamais pour un champ sensible). */
  printable: boolean;
  version: number;
  /** Renseigné par l'API du portail externe : vrai si le rôle externe de l'appelant peut saisir ce champ. */
  writable?: boolean;
}

/** Corps de création d'un champ. */
export interface FieldDefinitionCreate {
  objectType: string;
  fieldKey: string;
  label: string;
  helpText: string | null;
  type: FieldType;
  required: boolean;
  choices: string[] | null;
  rules: FieldRules | null;
  displayOrder: number;
  readRoles: string[];
  writeRoles: string[];
  sensitive: boolean;
  /** Imprimable (PDF et e-mails) ; refusé par le serveur (400) si le champ est sensible. */
  printable: boolean;
}

/** Corps de modification (clé, type et type d'objet immuables). */
export interface FieldDefinitionUpdate {
  label: string;
  helpText: string | null;
  required: boolean;
  choices: string[] | null;
  rules: FieldRules | null;
  displayOrder: number;
  active: boolean;
  readRoles: string[];
  writeRoles: string[];
  sensitive: boolean;
  /** Imprimable (PDF et e-mails) ; refusé par le serveur (400) si le champ est sensible. */
  printable: boolean;
}

/** Valeurs saisies : clé du champ → valeur (null = supprimée à la mise à jour). */
export type CustomFieldValues = Record<string, unknown>;

/** Réponse de `GET <values-path>/{objectType}/search` : identifiants des objets dont le champ égale la valeur. */
export interface CustomValuesSearchResult {
  ids: string[];
  page: number;
  size: number;
  hasMore: boolean;
}
