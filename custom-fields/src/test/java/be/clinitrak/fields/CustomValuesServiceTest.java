package be.clinitrak.fields;

import org.junit.jupiter.api.BeforeEach;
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
    }

    MemoryStore store = new MemoryStore();
    CustomValuesService service;
    UUID invoice = UUID.randomUUID();
    String tenant = "t1";

    @BeforeEach
    void setUp() {
        var repo = new FieldDefinitionServiceTest.MemoryRepo();
        var defs = new FieldDefinitionService(repo, List.of(), Set.of("INVOICE"));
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
}
