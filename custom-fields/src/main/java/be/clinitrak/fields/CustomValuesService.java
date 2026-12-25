package be.clinitrak.fields;

import org.springframework.http.HttpStatus;

import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Lecture et écriture des champs configurables de n'importe quel objet déclaré dans {@link CustomValuesProperties}, sans code
 * propre à l'objet. La validation, le filtrage par rôle de lecture/écriture de chaque champ et le tenant sont ceux de
 * {@link CustomFields} ; l'écriture exige en plus un rôle autorisé pour le type d'objet (administrateurs par défaut) et
 * respecte la garde d'état éventuelle (ex. facture modifiable seulement en brouillon).
 */
public class CustomValuesService {

    private static final Pattern IDENTIFIER = Pattern.compile("^[a-z][a-z0-9_]{0,62}$");
    private static final Pattern GUARD = Pattern.compile("^([a-z][a-z0-9_]{0,62})=([A-Za-z0-9_]+(\\|[A-Za-z0-9_]+)*)$");
    private static final Set<String> ALWAYS = Set.of("ROLE_ADMIN_TENANT", "ROLE_SUPER_ADMIN");

    private record Type(String table, Set<String> writeRoles, String guardColumn, List<String> guardValues) {
    }

    private final CustomValuesStore store;
    private final CustomFields customFields;
    private final FieldTenantResolver tenants;
    private final Map<String, Type> types = new HashMap<>();

    /**
     * @param store        accès aux valeurs
     * @param customFields validation et filtrage
     * @param tenants      tenant courant
     * @param properties   objets branchés (tables, rôles, gardes) ; une configuration invalide empêche le démarrage
     */
    public CustomValuesService(CustomValuesStore store, CustomFields customFields, FieldTenantResolver tenants,
                               CustomValuesProperties properties) {
        this.store = store;
        this.customFields = customFields;
        this.tenants = tenants;
        properties.tables().forEach((type, table) -> {
            if (!IDENTIFIER.matcher(table).matches()) {
                throw new IllegalStateException("Nom de table invalide pour " + type);
            }
            Set<String> roles = new LinkedHashSet<>(ALWAYS);
            Arrays.stream(properties.writeRoles().getOrDefault(type, "").split(","))
                .map(String::trim).filter(r -> !r.isEmpty()).map(r -> r.startsWith("ROLE_") ? r : "ROLE_" + r).forEach(roles::add);
            String guard = properties.writeGuards().get(type);
            String column = null;
            List<String> values = List.of();
            if (guard != null && !guard.isBlank()) {
                var m = GUARD.matcher(guard.trim());
                if (!m.matches()) {
                    throw new IllegalStateException("Garde d'écriture invalide pour " + type + " (attendu : colonne=VALEUR1|VALEUR2)");
                }
                column = m.group(1);
                values = List.of(m.group(2).split("\\|"));
            }
            types.put(type, new Type(table, roles, column, values));
        });
    }

    /**
     * @param objectType type d'objet
     * @param id         identifiant de l'objet
     * @return les valeurs lisibles par l'utilisateur courant
     */
    public Map<String, Object> read(String objectType, UUID id) {
        Type t = type(objectType);
        var row = store.find(t.table(), id, tenant(), null).orElseThrow(() -> notFound());
        return customFields.read(objectType, row.values());
    }

    /**
     * Met à jour des valeurs (une clé à {@code null} supprime la valeur ; les champs non soumis restent inchangés).
     *
     * @param objectType  type d'objet
     * @param id          identifiant
     * @param submitted   valeurs soumises
     * @param authorities rôles de l'utilisateur courant
     * @return les valeurs lisibles après modification
     */
    public Map<String, Object> write(String objectType, UUID id, Map<String, Object> submitted, Collection<String> authorities) {
        Type t = type(objectType);
        if (authorities.stream().noneMatch(t.writeRoles()::contains)) {
            throw new FieldException(HttpStatus.FORBIDDEN, "Modification des champs de cet objet non autorisée");
        }
        String tenant = tenant();
        var row = store.find(t.table(), id, tenant, t.guardColumn()).orElseThrow(() -> notFound());
        if (t.guardColumn() != null && !t.guardValues().contains(row.guardValue())) {
            throw new FieldException(HttpStatus.CONFLICT, "Cet objet n'est plus modifiable dans son état actuel");
        }
        Map<String, Object> merged = customFields.write(objectType, row.values(), submitted);
        if (!store.update(t.table(), id, tenant, merged, t.guardColumn(), t.guardValues())) {
            throw new FieldException(HttpStatus.CONFLICT, "Cet objet a changé : rechargez puis réessayez");
        }
        return customFields.read(objectType, merged);
    }

    private Type type(String objectType) {
        Type t = types.get(objectType);
        if (t == null) {
            throw new FieldException(HttpStatus.NOT_FOUND, "Type d'objet inconnu");
        }
        return t;
    }

    private String tenant() {
        String tenant = tenants.tenantId();
        if (tenant == null || tenant.isBlank()) {
            throw new FieldException(HttpStatus.FORBIDDEN, "Tenant non résolu");
        }
        return tenant;
    }

    private static FieldException notFound() {
        return new FieldException(HttpStatus.NOT_FOUND, "Objet introuvable");
    }
}
