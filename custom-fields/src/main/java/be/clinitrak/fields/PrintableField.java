package be.clinitrak.fields;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Map;

/**
 * Champ configurable destiné à un document imprimé (PDF) ou à un e-mail : libellé et valeur déjà formatée en texte.
 *
 * @param label libellé du champ
 * @param value valeur lisible (booléen « Oui »/« Non », liste jointe par {@code ", "}, nombre sans notation scientifique, date {@code jj/MM/aaaa})
 */
public record PrintableField(String label, String value) {

    /** Séparateur des valeurs d'un champ à choix multiples. */
    public static final String LIST_SEPARATOR = ", ";

    /**
     * Sélectionne et formate les champs imprimables d'un objet. Sont retenus, dans l'ordre d'affichage : les champs non système,
     * actifs, marqués imprimables, non sensibles (garde-fou même si une donnée ancienne cumule les deux drapeaux), que l'appelant
     * a le droit de lire et dont la valeur est renseignée. Les champs de type DATE sont formatés {@code jj/MM/aaaa} (valeur non reconnue : texte tel quel).
     *
     * @param definitions définitions de l'objet (déjà triées)
     * @param stored      valeurs stockées de l'objet
     * @param roles       rôles de l'appelant (vide pour un envoi sans utilisateur : seuls les champs sans restriction de lecture)
     * @return champs à imprimer, jamais null
     */
    public static List<PrintableField> select(List<FieldDefinition> definitions, Map<String, Object> stored,
                                              Collection<String> roles) {
        if (stored == null || stored.isEmpty()) {
            return List.of();
        }
        return definitions.stream()
            .filter(d -> !d.systemField() && d.active() && d.printable() && !d.sensitive()
                && FieldValidator.canRead(d, roles) && stored.get(d.fieldKey()) != null)
            .map(d -> new PrintableField(d.label(), d.type() == FieldType.DATE
                ? formatDate(stored.get(d.fieldKey())) : format(stored.get(d.fieldKey()))))
            .filter(f -> !f.value().isBlank())
            .toList();
    }

    /** Format d'affichage des dates. */
    private static final java.time.format.DateTimeFormatter DATE_FORMAT = java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy");

    /**
     * Formate une date stockée au format ISO en {@code jj/MM/aaaa} ; toute autre valeur est rendue telle quelle.
     *
     * @param value valeur stockée
     * @return date lisible ; vide pour {@code null}
     */
    static String formatDate(Object value) {
        String text = format(value);
        try {
            return java.time.LocalDate.parse(text.trim()).format(DATE_FORMAT);
        } catch (java.time.format.DateTimeParseException e) {
            return text;
        }
    }

    /**
     * Formate une valeur stockée en texte lisible.
     *
     * @param value valeur (texte, booléen, nombre ou liste)
     * @return texte ; vide pour {@code null}
     */
    static String format(Object value) {
        if (value == null) {
            return "";
        }
        if (value instanceof Boolean b) {
            return b ? "Oui" : "Non";
        }
        if (value instanceof Number n) {
            BigDecimal d = new BigDecimal(n.toString());
            return d.signum() == 0 ? "0" : d.stripTrailingZeros().toPlainString();
        }
        if (value instanceof Collection<?> c) {
            return c.stream().map(PrintableField::format).filter(s -> !s.isBlank())
                .collect(java.util.stream.Collectors.joining(LIST_SEPARATOR));
        }
        return value.toString();
    }
}
