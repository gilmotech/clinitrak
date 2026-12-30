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

    /**
     * Champs imprimables d'<b>un</b> objet (libellé + valeur formatée), à insérer dans un PDF ou un e-mail : champs actifs
     * marqués imprimables, jamais sensibles, lisibles par l'utilisateur courant (sans utilisateur, seuls les champs sans
     * restriction de lecture), renseignés, dans l'ordre d'affichage. Booléen « Oui »/« Non », liste jointe par {@code ", "},
     * nombre sans notation scientifique. L'objet doit appartenir au tenant courant, sinon 404.
     *
     * @param objectType type d'objet
     * @param id         identifiant de l'objet
     * @return champs à imprimer (vide si aucun)
     */
    public List<PrintableField> printableFields(String objectType, UUID id) {
        Type t = type(objectType);
        var row = store.find(t.table(), id, tenant(), null).orElseThrow(() -> notFound());
        return customFields.printable(objectType, row.values());
    }

    /** Taille de page maximale de la recherche. */
    public static final int MAX_PAGE_SIZE = 100;

    /** Plafond d'identifiants par appel de {@link #valuesFor}. */
    public static final int MAX_EXPORT_IDS = 5000;

    /**
     * Page de résultats de recherche.
     *
     * @param ids     identifiants de la page
     * @param page    numéro de page (à partir de 0)
     * @param size    taille effective (plafonnée)
     * @param hasMore vrai s'il existe une page suivante
     */
    public record SearchResult(List<UUID> ids, int page, int size, boolean hasMore) {
    }

    /**
     * Recherche les objets du tenant dont un champ configurable vaut exactement une valeur (comparaison textuelle :
     * {@code true}, {@code 12.5}, {@code 2026-03-01}). La clé doit être un champ actif que l'appelant peut lire, sinon
     * 404 : la recherche ne révèle pas l'existence d'un champ illisible.
     *
     * @param objectType type d'objet
     * @param key        clé du champ
     * @param value      valeur recherchée
     * @param page       page à partir de 0
     * @param size       taille demandée, plafonnée à {@value #MAX_PAGE_SIZE}
     * @return identifiants de la page
     */
    public SearchResult search(String objectType, String key, String value, int page, int size) {
        Type t = type(objectType);
        if (key == null || value == null) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Paramètres key et value requis");
        }
        customFields.readableField(objectType, key)
            .orElseThrow(() -> new FieldException(HttpStatus.NOT_FOUND, "Champ inconnu"));
        int p = Math.max(page, 0);
        int s = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        List<UUID> found = store.searchIds(t.table(), tenant(), key, value, p * s, s + 1);
        boolean more = found.size() > s;
        return new SearchResult(more ? List.copyOf(found.subList(0, s)) : List.copyOf(found), p, s, more);
    }

    /**
     * Valeurs lisibles de plusieurs objets, pour ajouter des colonnes à un export (Excel, profil d'export). Seules les
     * valeurs que l'appelant peut lire sont renvoyées (champs inactifs, illisibles et {@code sensitive} non autorisés exclus) ;
     * les objets absents, supprimés ou d'un autre tenant n'apparaissent pas. À appeler une fois par export, pas par ligne.
     *
     * @param objectType type d'objet
     * @param ids        identifiants (au plus {@value #MAX_EXPORT_IDS})
     * @return valeurs par identifiant
     */
    public Map<UUID, Map<String, Object>> valuesFor(String objectType, Collection<UUID> ids) {
        Type t = type(objectType);
        if (ids.size() > MAX_EXPORT_IDS) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Trop d'objets pour un seul appel");
        }
        Map<UUID, Map<String, Object>> out = new java.util.LinkedHashMap<>();
        store.findMany(t.table(), ids, tenant()).forEach((id, v) -> out.put(id, customFields.read(objectType, v)));
        return out;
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
