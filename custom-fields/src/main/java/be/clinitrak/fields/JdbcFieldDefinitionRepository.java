package be.clinitrak.fields;

import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.sql.Timestamp;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/** Implémentation JDBC (PostgreSQL, colonnes JSONB) de {@link FieldDefinitionRepository}. */
public class JdbcFieldDefinitionRepository implements FieldDefinitionRepository {

    private static final String COLUMNS = "id, tenant_id, object_type, field_key, label, help_text, data_type, required, "
        + "choices::text AS choices, rules::text AS rules, display_order, system_field, active, "
        + "read_roles::text AS read_roles, write_roles::text AS write_roles, sensitive, printable, version, updated_at";

    private final JdbcClient jdbc;
    private final ObjectMapper mapper;

    /**
     * @param jdbc   client JDBC de la base du service
     * @param mapper sérialiseur JSON
     */
    public JdbcFieldDefinitionRepository(JdbcClient jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    @Override
    public List<FieldDefinition> findAll(String tenantId, String objectType) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM field_definitions WHERE tenant_id = :t AND object_type = :o")
            .param("t", tenantId).param("o", objectType)
            .query((rs, n) -> map(rs)).list().stream()
            .sorted(Comparator.comparingInt(FieldDefinition::displayOrder).thenComparing(FieldDefinition::fieldKey))
            .toList();
    }

    @Override
    public Optional<FieldDefinition> findById(String tenantId, UUID id) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM field_definitions WHERE tenant_id = :t AND id = :i")
            .param("t", tenantId).param("i", id).query((rs, n) -> map(rs)).optional();
    }

    @Override
    public Optional<FieldDefinition> findByKey(String tenantId, String objectType, String fieldKey) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM field_definitions WHERE tenant_id = :t AND object_type = :o AND field_key = :k")
            .param("t", tenantId).param("o", objectType).param("k", fieldKey).query((rs, n) -> map(rs)).optional();
    }

    @Override
    public FieldDefinition insert(FieldDefinition d) {
        UUID id = d.id() != null ? d.id() : UUID.randomUUID();
        jdbc.sql("INSERT INTO field_definitions (id, tenant_id, object_type, field_key, label, help_text, data_type, required, "
                + "choices, rules, display_order, system_field, active, read_roles, write_roles, sensitive, printable, version) "
                + "VALUES (:id, :t, :o, :k, :l, :h, :dt, :r, CAST(:c AS jsonb), CAST(:ru AS jsonb), :ord, :sys, :act, "
                + "CAST(:rr AS jsonb), CAST(:wr AS jsonb), :sens, :prt, 1)")
            .param("id", id).param("t", d.tenantId()).param("o", d.objectType()).param("k", d.fieldKey())
            .param("l", d.label()).param("h", d.helpText()).param("dt", d.type().name()).param("r", d.required())
            .param("c", json(d.choices())).param("ru", json(d.rules())).param("ord", d.displayOrder())
            .param("sys", d.systemField()).param("act", d.active()).param("rr", json(d.readRoles()))
            .param("wr", json(d.writeRoles())).param("sens", d.sensitive()).param("prt", d.printable()).update();
        return findById(d.tenantId(), id).orElseThrow();
    }

    @Override
    public FieldDefinition update(FieldDefinition d) {
        jdbc.sql("UPDATE field_definitions SET label = :l, help_text = :h, required = :r, choices = CAST(:c AS jsonb), "
                + "rules = CAST(:ru AS jsonb), display_order = :ord, active = :act, read_roles = CAST(:rr AS jsonb), "
                + "write_roles = CAST(:wr AS jsonb), sensitive = :sens, printable = :prt, version = version + 1, updated_at = NOW() "
                + "WHERE tenant_id = :t AND id = :id")
            .param("l", d.label()).param("h", d.helpText()).param("r", d.required()).param("c", json(d.choices()))
            .param("ru", json(d.rules())).param("ord", d.displayOrder()).param("act", d.active())
            .param("rr", json(d.readRoles())).param("wr", json(d.writeRoles())).param("sens", d.sensitive())
            .param("prt", d.printable()).param("t", d.tenantId()).param("id", d.id()).update();
        return findById(d.tenantId(), d.id()).orElseThrow();
    }

    private FieldDefinition map(java.sql.ResultSet rs) throws java.sql.SQLException {
        Timestamp ts = rs.getTimestamp("updated_at");
        return new FieldDefinition(rs.getObject("id", UUID.class), rs.getString("tenant_id"), rs.getString("object_type"),
            rs.getString("field_key"), rs.getString("label"), rs.getString("help_text"),
            FieldType.valueOf(rs.getString("data_type")), rs.getBoolean("required"),
            read(rs.getString("choices"), new TypeReference<List<String>>() { }, List.of()),
            read(rs.getString("rules"), new TypeReference<FieldRules>() { }, FieldRules.NONE),
            rs.getInt("display_order"), rs.getBoolean("system_field"), rs.getBoolean("active"),
            new LinkedHashSet<>(read(rs.getString("read_roles"), new TypeReference<List<String>>() { }, List.<String>of())),
            new LinkedHashSet<>(read(rs.getString("write_roles"), new TypeReference<List<String>>() { }, List.<String>of())),
            rs.getBoolean("sensitive"), rs.getBoolean("printable"), rs.getInt("version"), ts != null ? ts.toInstant() : null);
    }

    private String json(Object value) {
        return mapper.writeValueAsString(value instanceof Set<?> set ? List.copyOf(set) : value);
    }

    private <T> T read(String text, TypeReference<T> type, T fallback) {
        return text == null || text.isBlank() ? fallback : mapper.readValue(text, type);
    }
}
