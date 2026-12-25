package be.clinitrak.fields;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.junit.jupiter.api.Test;

import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CustomValuesServiceTest {

    /** Stockage mémoire : une ligne par id, appartenant à un tenant, avec une colonne de garde « status ». */
    static class MemoryStore implements CustomValuesStore {
        final Map<UUID, Map<String, Object>> values = new HashMap<>();
        final Map<UUID, String> tenants = new HashMap<>();
        final Map<UUID, String> status = new HashMap<>();

        public Optional<Row> find(String table, UUID id, String tenantId, String guardColumn) {
            if (!tenantId.equals(tenants.get(id))) {
                return Optional.empty();
            }
            return Optional.of(new Row(new HashMap<>(values.get(id)), guardColumn == null ? null : status.get(id)));
        }

        public boolean update(String table, UUID id, String tenantId, Map<String, Object> v, String guardColumn,
                              Collection<String> guardValues) {
            if (!tenantId.equals(tenants.get(id)) || (guardColumn != null && !guardValues.contains(status.get(id)))) {
                return false;
            }
            values.put(id, new HashMap<>(v));
            return true;
        }

        final Set<UUID> deleted = new java.util.HashSet<>();

        public Map<UUID, Map<String, Object>> findMany(String table, Collection<UUID> ids, String tenantId) {
            Map<UUID, Map<String, Object>> out = new java.util.LinkedHashMap<>();
            ids.stream().filter(i -> tenantId.equals(tenants.get(i)) && !deleted.contains(i))
                .forEach(i -> out.put(i, new HashMap<>(values.get(i))));
            return out;
        }

        public List<UUID> searchIds(String table, String tenantId, String key, String value, int offset, int limit) {
            return values.entrySet().stream()
                .filter(e -> tenantId.equals(tenants.get(e.getKey())) && !deleted.contains(e.getKey())
                    && e.getValue().get(key) != null && value.equals(String.valueOf(e.getValue().get(key))))
                .map(Map.Entry::getKey).sorted().skip(offset).limit(limit).toList();
        }
    }

    FieldDefinitionService defs;

    private void as(String... roles) {
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("u", "p", roles));
    }

    private void addField(String key, boolean sensitive, Set<String> read, Set<String> write) {
        defs.create("t1", new FieldDefinition(null, null, "INVOICE", key, key, null, FieldType.TEXT,
            false, List.of(), FieldRules.NONE, 2, false, true, read, write, sensitive, 1, null));
    }

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    MemoryStore store = new MemoryStore();
    CustomValuesService service;
    UUID invoice = UUID.randomUUID();
    String tenant = "t1";

    @BeforeEach
    void setUp() {
        var repo = new FieldDefinitionServiceTest.MemoryRepo();
        defs = new FieldDefinitionService(repo, List.of(), Set.of("INVOICE"));
        defs.create("t1", new FieldDefinition(null, null, "INVOICE", "po_number", "N° bon de commande", null, FieldType.TEXT,
            false, List.of(), FieldRules.NONE, 1, false, true, Set.of(), Set.of(), false, 1, null));
        var customFields = new CustomFields(defs, () -> tenant);
        var props = new CustomValuesProperties(Map.of("INVOICE", "invoices"), Map.of("INVOICE", "ROLE_CTC_COFI"),
            Map.of("INVOICE", "status=DRAFT"));
        service = new CustomValuesService(store, customFields, () -> tenant, props);
        store.values.put(invoice, new HashMap<>());
        store.tenants.put(invoice, "t1");
        store.status.put(invoice, "DRAFT");
    }

    @Test
    void writeThenRead() {
        service.write("INVOICE", invoice, Map.of("po_number", "PO-7"), List.of("ROLE_CTC_COFI"));
        assertThat(service.read("INVOICE", invoice)).containsEntry("po_number", "PO-7");
    }

    @Test
    void roleWithoutRightIsForbidden() {
        assertThatThrownBy(() -> service.write("INVOICE", invoice, Map.of("po_number", "x"), List.of("ROLE_PHARMACIST")))
            .isInstanceOf(FieldException.class).hasMessageContaining("non autorisée");
    }

    @Test
    void tenantAdminAlwaysAllowed() {
        service.write("INVOICE", invoice, Map.of("po_number", "A"), List.of("ROLE_ADMIN_TENANT"));
        assertThat(store.values.get(invoice)).containsEntry("po_number", "A");
    }

    @Test
    void frozenOnceNotDraft() {
        store.status.put(invoice, "ISSUED");
        assertThatThrownBy(() -> service.write("INVOICE", invoice, Map.of("po_number", "x"), List.of("ROLE_CTC_COFI")))
            .isInstanceOf(FieldException.class).hasMessageContaining("plus modifiable");
        assertThat(service.read("INVOICE", invoice)).isEmpty();
    }

    @Test
    void otherTenantSeesNotFound() {
        tenant = "t2";
        assertThatThrownBy(() -> service.read("INVOICE", invoice)).isInstanceOf(FieldException.class).hasMessageContaining("introuvable");
        assertThatThrownBy(() -> service.write("INVOICE", invoice, Map.of(), List.of("ROLE_ADMIN_TENANT")))
            .isInstanceOf(FieldException.class);
    }

    @Test
    void unknownTypeAndUnknownFieldAreRejected() {
        assertThatThrownBy(() -> service.read("NOPE", invoice)).isInstanceOf(FieldException.class);
        assertThatThrownBy(() -> service.write("INVOICE", invoice, Map.of("ghost", "x"), List.of("ROLE_CTC_COFI")))
            .isInstanceOf(FieldException.class);
    }

    @Test
    void invalidConfigurationFailsAtStartup() {
        var customFields = new CustomFields(new FieldDefinitionService(new FieldDefinitionServiceTest.MemoryRepo(), List.of(), Set.of()), () -> "t1");
        assertThatThrownBy(() -> new CustomValuesService(store, customFields, () -> "t1",
            new CustomValuesProperties(Map.of("X", "invoices; DROP TABLE x"), Map.of(), Map.of())))
            .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new CustomValuesService(store, customFields, () -> "t1",
            new CustomValuesProperties(Map.of("X", "invoices"), Map.of(), Map.of("X", "status = DRAFT; --"))))
            .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void sqlAdaptsToTableColumns() {
        String up = JdbcCustomValuesStore.updateSql("invoices", Set.of("id", "tenant_id", "custom_fields", "updated_at", "version_lock", "deleted_at"),
            "status", 1);
        assertThat(up).contains("updated_at = NOW()").contains("version_lock = COALESCE(version_lock, 0) + 1")
            .contains("deleted_at IS NULL").contains("IN (:g0)");
        String sel = JdbcCustomValuesStore.selectSql("study_contacts", Set.of("id", "tenant_id", "custom_fields", "deleted"), null);
        assertThat(sel).contains("COALESCE(deleted, FALSE) = FALSE").doesNotContain("guard_value");
    }

    @Test
    void sensitiveFieldIsHiddenFromOrdinaryRolesEvenWhenRolesAreEmpty() {
        addField("diagnosis", true, Set.of(), Set.of());
        as("ROLE_ADMIN_TENANT");
        service.write("INVOICE", invoice, Map.of("diagnosis", "secret"), List.of("ROLE_ADMIN_TENANT"));
        as("ROLE_CTC_COFI");
        assertThat(service.read("INVOICE", invoice)).doesNotContainKey("diagnosis");
        assertThatThrownBy(() -> service.write("INVOICE", invoice, Map.of("diagnosis", "x"), List.of("ROLE_CTC_COFI")))
            .isInstanceOf(FieldException.class).hasMessageContaining("non modifiable");
        assertThat(store.values.get(invoice)).containsEntry("diagnosis", "secret");
        as("ROLE_ADMIN_TENANT");
        assertThat(service.read("INVOICE", invoice)).containsEntry("diagnosis", "secret");
        as("ROLE_SUPER_ADMIN");
        assertThat(service.read("INVOICE", invoice)).containsEntry("diagnosis", "secret");
    }

    @Test
    void sensitiveFieldHonoursExplicitRoles() {
        addField("diagnosis", true, Set.of("ROLE_DPO"), Set.of("ROLE_DPO"));
        as("ROLE_DPO");
        service.write("INVOICE", invoice, Map.of("diagnosis", "d"), List.of("ROLE_ADMIN_TENANT"));
        assertThat(service.read("INVOICE", invoice)).containsEntry("diagnosis", "d");
        as("ROLE_OTHER");
        assertThat(service.read("INVOICE", invoice)).doesNotContainKey("diagnosis");
    }

    @Test
    void searchFindsMatchingActiveReadableFieldsOnly() {
        UUID other = UUID.randomUUID();
        store.values.put(other, new HashMap<>(Map.of("po_number", "PO-7")));
        store.tenants.put(other, "t1");
        UUID foreign = UUID.randomUUID();
        store.values.put(foreign, new HashMap<>(Map.of("po_number", "PO-7")));
        store.tenants.put(foreign, "t2");
        UUID gone = UUID.randomUUID();
        store.values.put(gone, new HashMap<>(Map.of("po_number", "PO-7")));
        store.tenants.put(gone, "t1");
        store.deleted.add(gone);
        service.write("INVOICE", invoice, Map.of("po_number", "PO-7"), List.of("ROLE_ADMIN_TENANT"));
        as("ROLE_CTC_COFI");
        var r = service.search("INVOICE", "po_number", "PO-7", 0, 50);
        assertThat(r.ids()).containsExactlyInAnyOrder(invoice, other).doesNotContain(foreign, gone);
        assertThat(service.search("INVOICE", "po_number", "none", 0, 50).ids()).isEmpty();
    }

    @Test
    void searchRejectsUnknownInactiveUnreadableAndSensitiveKeys() {
        addField("diagnosis", true, Set.of(), Set.of());
        addField("hr_note", false, Set.of("ROLE_HR"), Set.of());
        as("ROLE_CTC_COFI");
        assertThatThrownBy(() -> service.search("INVOICE", "ghost", "x", 0, 10)).isInstanceOf(FieldException.class);
        assertThatThrownBy(() -> service.search("INVOICE", "diagnosis", "x", 0, 10)).isInstanceOf(FieldException.class);
        assertThatThrownBy(() -> service.search("INVOICE", "hr_note", "x", 0, 10)).isInstanceOf(FieldException.class);
        assertThatThrownBy(() -> service.search("INVOICE", "po_number'; --", "x", 0, 10)).isInstanceOf(FieldException.class);
        assertThatThrownBy(() -> service.search("INVOICE", "po_number", null, 0, 10)).isInstanceOf(FieldException.class);
        as("ROLE_ADMIN_TENANT");
        assertThat(service.search("INVOICE", "diagnosis", "x", 0, 10).ids()).isEmpty();
    }

    @Test
    void searchPaginatesAndCapsPageSize() {
        for (int i = 0; i < 150; i++) {
            UUID id = UUID.randomUUID();
            store.values.put(id, new HashMap<>(Map.of("po_number", "same")));
            store.tenants.put(id, "t1");
        }
        as("ROLE_CTC_COFI");
        var first = service.search("INVOICE", "po_number", "same", 0, 1000);
        assertThat(first.size()).isEqualTo(100);
        assertThat(first.ids()).hasSize(100);
        assertThat(first.hasMore()).isTrue();
        var second = service.search("INVOICE", "po_number", "same", 1, 100);
        assertThat(second.ids()).hasSize(50);
        assertThat(second.hasMore()).isFalse();
        assertThat(service.search("INVOICE", "po_number", "same", -3, 0).size()).isEqualTo(1);
    }

    @Test
    void valuesForFiltersByReadRolesAndTenant() {
        addField("diagnosis", true, Set.of(), Set.of());
        UUID foreign = UUID.randomUUID();
        store.values.put(foreign, new HashMap<>(Map.of("po_number", "F")));
        store.tenants.put(foreign, "t2");
        store.values.get(invoice).put("po_number", "PO-1");
        store.values.get(invoice).put("diagnosis", "secret");
        as("ROLE_CTC_COFI");
        var out = service.valuesFor("INVOICE", List.of(invoice, foreign, UUID.randomUUID()));
        assertThat(out).containsOnlyKeys(invoice);
        assertThat(out.get(invoice)).containsEntry("po_number", "PO-1").doesNotContainKey("diagnosis");
        as("ROLE_ADMIN_TENANT");
        assertThat(service.valuesFor("INVOICE", List.of(invoice)).get(invoice)).containsEntry("diagnosis", "secret");
        assertThat(service.valuesFor("INVOICE", List.of())).isEmpty();
    }

    @Test
    void searchSqlBindsKeyAndValue() {
        String sql = JdbcCustomValuesStore.searchSql("invoices", Set.of("id", "tenant_id", "custom_fields", "deleted"));
        assertThat(sql).contains("custom_fields ->> CAST(:k AS TEXT) = :v").contains("COALESCE(deleted, FALSE) = FALSE")
            .contains("LIMIT :lim OFFSET :off");
        assertThat(JdbcCustomValuesStore.findManySql("invoices", Set.of("deleted_at"), 2)).contains("IN (:i0, :i1)")
            .contains("deleted_at IS NULL");
    }
}
