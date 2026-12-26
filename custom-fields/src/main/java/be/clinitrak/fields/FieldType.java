package be.clinitrak.fields;

/** Types de champs configurables. */
public enum FieldType {
    /** Texte court. */
    TEXT,
    /** Texte long. */
    LONG_TEXT,
    /** Nombre décimal. */
    NUMBER,
    /** Date ISO (AAAA-MM-JJ). */
    DATE,
    /** Booléen. */
    BOOLEAN,
    /** Choix unique parmi {@code choices}. */
    SELECT,
    /** Choix multiples parmi {@code choices}. */
    MULTI_SELECT
}
