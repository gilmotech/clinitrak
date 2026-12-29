package be.clinitrak.fields;

import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Implémentation JDBC. S'adapte à la table : suppression logique ({@code deleted} ou {@code deleted_at}), verrou optimiste
 * ({@code version} ou {@code version_lock}, incrémenté pour qu'une sauvegarde JPA obsolète échoue au lieu d'écraser) et
 * {@code updated_at}, détectés une fois dans {@code information_schema}. Les noms de table viennent de la configuration
 * (jamais de la requête) et sont validés ; toutes les valeurs sont des paramètres liés.
 */
public class JdbcCustomValuesStore implements CustomValuesStore {

    private final JdbcClient jdbc;
    private final ObjectMapper mapper;
    private final Map<String, Set<String>> columnsByTable = new ConcurrentHashMap<>();

    /**
     * @param jdbc   client JDBC du service
     * @param mapper sérialisation JSON
     */
    public JdbcCustomValuesStore(JdbcClient jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    @Override
    public Optional<Row> find(String table, UUID id, String tenantId, String guardColumn) {
        Set<String> cols = columns(table);
        var spec = jdbc.sql(selectSql(table, cols, guardColumn)).param("id", id).param("t", tenantId);
        return spec.query((rs, n) -> new Row(parse(rs.getString("custom_fields")), guardColumn == null ? null : rs.getString("guard_value")))
            .optional();
    }

    @Override
    public boolean update(String table, UUID id, String tenantId, Map<String, Object> values, String guardColumn,
                          Collection<String> guardValues) {
        Set<String> cols = columns(table);
        var spec = jdbc.sql(updateSql(table, cols, guardColumn, guardValues == null ? 0 : guardValues.size()))
            .param("v", mapper.writeValueAsString(values)).param("id", id).param("t", tenantId);
        if (guardColumn != null) {
            int i = 0;
            for (String g : guardValues) {
                spec = spec.param("g" + i++, g);
            }
        }
        return spec.update() == 1;
    }

    @Override
    public Map<UUID, Map<String, Object>> findMany(String table, Collection<UUID> ids, String tenantId) {
        Map<UUID, Map<String, Object>> out = new LinkedHashMap<>();
        if (ids.isEmpty()) {
            return out;
        }
        Set<String> cols = columns(table);
        List<UUID> list = List.copyOf(ids);
        jdbc.sql(findManySql(table, cols, list.size())).params(manyParams(list, tenantId))
            .query((rs, n) -> {
                out.put(rs.getObject("id", UUID.class), parse(rs.getString("custom_fields")));
                return null;
            }).list();
        return out;
    }

    @Override
    public List<UUID> searchIds(String table, String tenantId, String key, String value, int offset, int limit) {
        return jdbc.sql(searchSql(table, columns(table)))
            .param("t", tenantId).param("k", key).param("v", value).param("lim", limit).param("off", offset)
            .query((rs, n) -> rs.getObject("id", UUID.class)).list();
    }

    private static Map<String, Object> manyParams(List<UUID> ids, String tenantId) {
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("t", tenantId);
        for (int i = 0; i < ids.size(); i++) {
            p.put("i" + i, ids.get(i));
        }
        return p;
    }

    /** @return SELECT de plusieurs lignes (visible pour les tests) */
    static String findManySql(String table, Set<String> cols, int count) {
        List<String> names = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            names.add(":i" + i);
        }
        return "SELECT id, custom_fields FROM " + table + " WHERE CAST(tenant_id AS VARCHAR) = :t AND id IN ("
            + String.join(", ", names) + ")" + notDeleted(cols);
    }

    /** @return recherche paramétrée : la clé et la valeur sont des paramètres liés, jamais concaténés (visible pour les tests) */
    static String searchSql(String table, Set<String> cols) {
        return "SELECT id FROM " + table + " WHERE CAST(tenant_id AS VARCHAR) = :t AND custom_fields ->> CAST(:k AS TEXT) = :v"
            + notDeleted(cols) + " ORDER BY id LIMIT :lim OFFSET :off";
    }

    /** @return SELECT de la ligne (visible pour les tests) */
    static String selectSql(String table, Set<String> cols, String guardColumn) {
        return "SELECT custom_fields" + (guardColumn != null ? ", CAST(" + guardColumn + " AS VARCHAR) AS guard_value" : "")
            + " FROM " + table + " WHERE id = :id AND CAST(tenant_id AS VARCHAR) = :t" + notDeleted(cols);
    }

    /** @return UPDATE de {@code custom_fields} (visible pour les tests) */
    static String updateSql(String table, Set<String> cols, String guardColumn, int guardCount) {
        StringBuilder sb = new StringBuilder("UPDATE ").append(table).append(" SET custom_fields = CAST(:v AS jsonb)");
        if (cols.contains("updated_at")) {
            sb.append(", updated_at = NOW()");
        }
        if (cols.contains("version")) {
            sb.append(", version = COALESCE(version, 0) + 1");
        } else if (cols.contains("version_lock")) {
            sb.append(", version_lock = COALESCE(version_lock, 0) + 1");
        }
        sb.append(" WHERE id = :id AND CAST(tenant_id AS VARCHAR) = :t").append(notDeleted(cols));
        if (guardColumn != null) {
            List<String> names = new ArrayList<>();
            for (int i = 0; i < guardCount; i++) {
                names.add(":g" + i);
            }
            sb.append(" AND CAST(").append(guardColumn).append(" AS VARCHAR) IN (").append(String.join(", ", names)).append(")");
        }
        return sb.toString();
    }

    private static String notDeleted(Set<String> cols) {
        if (cols.contains("deleted")) {
            return " AND COALESCE(deleted, FALSE) = FALSE";
        }
        return cols.contains("deleted_at") ? " AND deleted_at IS NULL" : "";
    }

    private Set<String> columns(String table) {
        return columnsByTable.computeIfAbsent(table, t -> {
            Set<String> cols = Set.copyOf(jdbc.sql("SELECT column_name FROM information_schema.columns "
                + "WHERE table_schema = current_schema() AND table_name = :t").param("t", t).query(String.class).list());
            if (!cols.contains("custom_fields") || !cols.contains("tenant_id") || !cols.contains("id")) {
                throw new IllegalStateException("Table " + t + " : colonnes id, tenant_id et custom_fields requises (migration manquante ?)");
            }
            return cols;
        });
    }

    private Map<String, Object> parse(String json) {
        if (json == null || json.isBlank()) {
            return new LinkedHashMap<>();
        }
        return mapper.readValue(json, new TypeReference<LinkedHashMap<String, Object>>() { });
    }
}
