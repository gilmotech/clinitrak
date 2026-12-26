package be.clinitrak.fields.conformance;

import be.clinitrak.fields.CustomValuesStore;

import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Stockage de valeurs en mémoire (tests sans base) : une ligne par identifiant, avec tenant, colonne de garde, suppression
 * logique et compteur de version, comme le font les tables réelles.
 */
public class MemoryCustomValuesStore implements CustomValuesStore {

    /** Valeurs {@code custom_fields} par ligne. */
    public final Map<UUID, Map<String, Object>> values = new HashMap<>();
    /** Tenant propriétaire de chaque ligne. */
    public final Map<UUID, String> tenants = new HashMap<>();
    /** Valeur de la colonne de garde de chaque ligne (null si l'objet n'a pas de garde). */
    public final Map<UUID, String> guard = new HashMap<>();
    /** Lignes supprimées logiquement. */
    public final Set<UUID> deleted = new HashSet<>();
    /** Verrou de version de chaque ligne (incrémenté à chaque écriture réussie). */
    public final Map<UUID, Integer> versions = new HashMap<>();

    /**
     * Ajoute une ligne vide.
     *
     * @param id         identifiant
     * @param tenantId   tenant propriétaire
     * @param guardValue valeur de la colonne de garde (peut être null)
     */
    public void addRow(UUID id, String tenantId, String guardValue) {
        values.put(id, new HashMap<>());
        tenants.put(id, tenantId);
        guard.put(id, guardValue);
        versions.put(id, 0);
    }

    private boolean visible(UUID id, String tenantId) {
        return tenantId.equals(tenants.get(id)) && !deleted.contains(id);
    }

    @Override
    public Optional<Row> find(String table, UUID id, String tenantId, String guardColumn) {
        if (!visible(id, tenantId)) {
            return Optional.empty();
        }
        return Optional.of(new Row(new LinkedHashMap<>(values.get(id)), guardColumn == null ? null : guard.get(id)));
    }

    @Override
    public boolean update(String table, UUID id, String tenantId, Map<String, Object> v, String guardColumn,
                          Collection<String> guardValues) {
        if (!visible(id, tenantId) || (guardColumn != null && !guardValues.contains(guard.get(id)))) {
            return false;
        }
        values.put(id, new LinkedHashMap<>(v));
        versions.merge(id, 1, Integer::sum);
        return true;
    }

    @Override
    public Map<UUID, Map<String, Object>> findMany(String table, Collection<UUID> ids, String tenantId) {
        Map<UUID, Map<String, Object>> out = new LinkedHashMap<>();
        ids.stream().filter(i -> visible(i, tenantId)).forEach(i -> out.put(i, new LinkedHashMap<>(values.get(i))));
        return out;
    }

    @Override
    public List<UUID> searchIds(String table, String tenantId, String key, String value, int offset, int limit) {
        return values.entrySet().stream()
            .filter(e -> visible(e.getKey(), tenantId) && e.getValue().get(key) != null
                && value.equals(String.valueOf(e.getValue().get(key))))
            .map(Map.Entry::getKey).sorted().skip(offset).limit(limit).toList();
    }
}
