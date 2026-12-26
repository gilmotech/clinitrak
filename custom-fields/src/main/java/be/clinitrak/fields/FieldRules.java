package be.clinitrak.fields;

import java.math.BigDecimal;

/**
 * Contraintes de validation d'un champ (toutes facultatives).
 *
 * @param minLength longueur minimale (TEXT, LONG_TEXT)
 * @param maxLength longueur maximale (TEXT, LONG_TEXT)
 * @param min       valeur minimale (NUMBER)
 * @param max       valeur maximale (NUMBER)
 * @param pattern   expression régulière complète (TEXT)
 */
public record FieldRules(Integer minLength, Integer maxLength, BigDecimal min, BigDecimal max, String pattern) {

    /** Aucune contrainte. */
    public static final FieldRules NONE = new FieldRules(null, null, null, null, null);
}
