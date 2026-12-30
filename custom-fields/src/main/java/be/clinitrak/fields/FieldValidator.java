package be.clinitrak.fields;

import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Validation et filtrage des valeurs de champs configurables.
 *
 * <p>Les champs système ne passent pas ici : leurs valeurs sont dans les colonnes natives de l'objet.
 * Super-administrateur : aucune restriction de rôle par champ.
 */
public final class FieldValidator {

    /** Rôle exempté des restrictions de lecture/écriture par champ. */
    public static final String SUPER_ADMIN = "ROLE_SUPER_ADMIN";

    /** Rôle administrateur du tenant : seul avec SUPER_ADMIN à accéder par défaut aux champs {@code sensitive}. */
    public static final String ADMIN_TENANT = "ROLE_ADMIN_TENANT";

    /** Nombre maximal de clés acceptées dans une seule écriture (protège contre les corps démesurés). */
    public static final int MAX_SUBMITTED_KEYS = 100;

    /** Longueur absolue maximale d'une valeur texte, quelle que soit la règle {@code maxLength} configurée. */
    public static final int MAX_TEXT_LENGTH = 10_000;

    /** Nombre maximal d'éléments d'une valeur multiple (avant dédoublonnage). */
    public static final int MAX_MULTI_VALUES = 100;

    private FieldValidator() {
    }

    /**
     * Applique des valeurs soumises à des valeurs existantes, après validation.
     *
     * <p>Une valeur {@code null} supprime le champ. Les champs que l'appelant ne peut pas lire restent intacts.
     * Les champs obligatoires actifs sont contrôlés sur le résultat fusionné.
     *
     * @param definitions définitions de l'objet (tous champs)
     * @param existing    valeurs actuelles (null = aucune)
     * @param submitted   valeurs soumises (null = aucun changement)
     * @param roles       rôles de l'appelant
     * @return valeurs fusionnées
     * @throws FieldException 400 listant toutes les erreurs (sans écho des valeurs)
     */
    public static Map<String, Object> apply(List<FieldDefinition> definitions, Map<String, Object> existing,
                                            Map<String, Object> submitted, Collection<String> roles) {
        Map<String, FieldDefinition> byKey = new LinkedHashMap<>();
        definitions.stream().filter(d -> !d.systemField()).forEach(d -> byKey.put(d.fieldKey(), d));
        Map<String, Object> merged = new LinkedHashMap<>(existing == null ? Map.of() : existing);
        List<String> errors = new ArrayList<>();

        if (submitted != null && submitted.size() > MAX_SUBMITTED_KEYS) {
            throw new FieldException(HttpStatus.BAD_REQUEST,
                "Champs configurables invalides : trop de champs soumis (" + MAX_SUBMITTED_KEYS + " au plus)");
        }
        if (submitted != null) {
            for (Map.Entry<String, Object> e : submitted.entrySet()) {
                FieldDefinition def = byKey.get(e.getKey());
                if (def == null || !def.active()) {
                    errors.add("champ inconnu : " + e.getKey());
                    continue;
                }
                if (!canWrite(def, roles)) {
                    errors.add("champ non modifiable avec vos droits : " + e.getKey());
                    continue;
                }
                if (e.getValue() == null) {
                    merged.remove(e.getKey());
                    continue;
                }
                String problem = check(def, e.getValue());
                if (problem != null) {
                    errors.add(e.getKey() + " : " + problem);
                } else {
                    merged.put(e.getKey(), normalize(def, e.getValue()));
                }
            }
        }
        for (FieldDefinition def : byKey.values()) {
            if (def.active() && def.required() && !merged.containsKey(def.fieldKey())
                && canWrite(def, roles)) {
                errors.add(def.fieldKey() + " : valeur obligatoire");
            }
        }
        if (!errors.isEmpty()) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Champs configurables invalides : " + String.join(" ; ", errors));
        }
        return merged;
    }

    /**
     * Ne garde que les valeurs que l'appelant a le droit de lire (champ actif, rôle de lecture accordé).
     *
     * @param definitions définitions de l'objet
     * @param values      valeurs stockées
     * @param roles       rôles de l'appelant
     * @return valeurs lisibles, jamais null
     */
    public static Map<String, Object> readable(List<FieldDefinition> definitions, Map<String, Object> values,
                                               Collection<String> roles) {
        Map<String, Object> out = new LinkedHashMap<>();
        if (values == null) {
            return out;
        }
        for (FieldDefinition def : definitions) {
            if (!def.systemField() && def.active() && values.containsKey(def.fieldKey())
                && canRead(def, roles)) {
                out.put(def.fieldKey(), values.get(def.fieldKey()));
            }
        }
        return out;
    }

    /**
     * Droit de lecture d'un champ. Un champ {@code sensitive} n'est lisible que par SUPER_ADMIN, ADMIN_TENANT ou un rôle
     * explicitement listé dans {@code readRoles} (une liste vide ne signifie plus « tous » pour un champ sensible).
     *
     * @param def   définition
     * @param roles rôles de l'appelant
     * @return vrai si l'appelant peut lire le champ
     */
    public static boolean canRead(FieldDefinition def, Collection<String> roles) {
        return def.sensitive() ? allowedSensitive(def.readRoles(), roles) : allowed(def.readRoles(), roles);
    }

    /**
     * Droit d'écriture d'un champ (mêmes règles que {@link #canRead} avec {@code writeRoles}).
     *
     * @param def   définition
     * @param roles rôles de l'appelant
     * @return vrai si l'appelant peut écrire le champ
     */
    public static boolean canWrite(FieldDefinition def, Collection<String> roles) {
        return def.sensitive() ? allowedSensitive(def.writeRoles(), roles) : allowed(def.writeRoles(), roles);
    }

    private static boolean allowedSensitive(Set<String> explicit, Collection<String> roles) {
        return roles.contains(SUPER_ADMIN) || roles.contains(ADMIN_TENANT)
            || (explicit != null && roles.stream().anyMatch(explicit::contains));
    }

    private static boolean allowed(Set<String> required, Collection<String> roles) {
        return required == null || required.isEmpty() || roles.contains(SUPER_ADMIN)
            || roles.stream().anyMatch(required::contains);
    }

    /** @return null si valide, sinon le motif (sans la valeur) */
    private static String check(FieldDefinition def, Object value) {
        FieldRules r = def.rules() == null ? FieldRules.NONE : def.rules();
        switch (def.type()) {
            case TEXT, LONG_TEXT -> {
                if (!(value instanceof String s)) {
                    return "texte attendu";
                }
                if (r.minLength() != null && s.length() < r.minLength()) {
                    return "au moins " + r.minLength() + " caractères";
                }
                int max = Math.min(MAX_TEXT_LENGTH,
                    r.maxLength() != null ? r.maxLength() : (def.type() == FieldType.TEXT ? 255 : MAX_TEXT_LENGTH));
                if (s.length() > max) {
                    return "au plus " + max + " caractères";
                }
                if (r.pattern() != null && !Pattern.compile(r.pattern()).matcher(s).matches()) {
                    return "format invalide";
                }
            }
            case NUMBER -> {
                BigDecimal n = number(value);
                if (n == null) {
                    return "nombre attendu";
                }
                if (r.min() != null && n.compareTo(r.min()) < 0) {
                    return "au moins " + r.min();
                }
                if (r.max() != null && n.compareTo(r.max()) > 0) {
                    return "au plus " + r.max();
                }
            }
            case DATE -> {
                try {
                    if (!(value instanceof String s)) {
                        return "date AAAA-MM-JJ attendue";
                    }
                    LocalDate.parse(s);
                } catch (DateTimeParseException e) {
                    return "date AAAA-MM-JJ attendue";
                }
            }
            case BOOLEAN -> {
                if (!(value instanceof Boolean)) {
                    return "booléen attendu";
                }
            }
            case SELECT -> {
                if (!(value instanceof String s) || !def.choices().contains(s)) {
                    return "choix non autorisé";
                }
            }
            case MULTI_SELECT -> {
                if (!(value instanceof Collection<?> c) || c.isEmpty() || c.size() > MAX_MULTI_VALUES
                    || !c.stream().allMatch(v -> v instanceof String s && def.choices().contains(s))) {
                    return "choix non autorisé";
                }
            }
            default -> {
                return "type inconnu";
            }
        }
        return null;
    }

    private static Object normalize(FieldDefinition def, Object value) {
        if (def.type() == FieldType.NUMBER) {
            return number(value);
        }
        if (def.type() == FieldType.MULTI_SELECT) {
            return List.copyOf(new java.util.LinkedHashSet<>((Collection<?>) value));
        }
        return value;
    }

    private static BigDecimal number(Object value) {
        if (value instanceof Number n) {
            return new BigDecimal(n.toString());
        }
        return null;
    }
}
