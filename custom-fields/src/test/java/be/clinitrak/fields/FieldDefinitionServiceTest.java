package be.clinitrak.fields;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FieldDefinitionServiceTest {

    /** Dépôt mémoire. */
    static class MemoryRepo implements FieldDefinitionRepository {
        final List<FieldDefinition> rows = new ArrayList<>();

        public List<FieldDefinition> findAll(String t, String o) {
            return rows.stream().filter(d -> d.tenantId().equals(t) && d.objectType().equals(o)).toList();
        }
        public Optional<FieldDefinition> findById(String t, UUID id) {
            return rows.stream().filter(d -> d.tenantId().equals(t) && d.id().equals(id)).findFirst();
        }
        public Optional<FieldDefinition> findByKey(String t, String o, String k) {
            return rows.stream().filter(d -> d.tenantId().equals(t) && d.objectType().equals(o) && d.fieldKey().equals(k)).findFirst();
        }
        public FieldDefinition insert(FieldDefinition d) {
            var n = new FieldDefinition(UUID.randomUUID(), d.tenantId(), d.objectType(), d.fieldKey(), d.label(), d.helpText(),
                d.type(), d.required(), d.choices(), d.rules(), d.displayOrder(), d.systemField(), d.active(), d.readRoles(),
                d.writeRoles(), d.sensitive(), d.printable(), 1, null);
            rows.add(n);
            return n;
        }
        public FieldDefinition update(FieldDefinition d) {
            var old = findById(d.tenantId(), d.id()).orElseThrow();
            rows.remove(old);
            var n = new FieldDefinition(d.id(), d.tenantId(), d.objectType(), d.fieldKey(), d.label(), d.helpText(), d.type(),
                d.required(), d.choices(), d.rules(), d.displayOrder(), d.systemField(), d.active(), d.readRoles(),
                d.writeRoles(), d.sensitive(), d.printable(), old.version() + 1, null);
            rows.add(n);
            return n;
        }
    }

    MemoryRepo repo;
    FieldDefinitionService service;

    @BeforeEach
    void setUp() {
        repo = new MemoryRepo();
        service = new FieldDefinitionService(repo,
            List.of(new FieldDefinitionService.SystemField("STUDY", "title", "Titre", FieldType.TEXT, true, 1)), Set.of());
    }

    private FieldDefinition draft(String key, FieldType type, List<String> choices) {
        return new FieldDefinition(null, null, "STUDY", key, "Libellé", null, type, false, choices, FieldRules.NONE, 5, false,
            true, Set.of(), Set.of(), false, 1, null);
    }

    @Test
    void listSeedsSystemFieldsPerTenantOnce() {
        assertThat(service.list("a", "STUDY")).extracting(FieldDefinition::fieldKey).containsExactly("title");
        service.list("a", "STUDY");
        service.list("b", "STUDY");
        assertThat(repo.rows).hasSize(2).allMatch(FieldDefinition::systemField);
    }

    @Test
    void createValidatesKeyChoicesAndDuplicates() {
        assertThatThrownBy(() -> service.create("a", draft("Bad Key", FieldType.TEXT, List.of()))).hasMessageContaining("Clé invalide");
        assertThatThrownBy(() -> service.create("a", draft("phase", FieldType.SELECT, List.of()))).hasMessageContaining("choix");
        assertThatThrownBy(() -> service.create("a", draft("phase", FieldType.TEXT, List.of("x")))).hasMessageContaining("choix");
        assertThat(service.create("a", draft("phase", FieldType.SELECT, List.of("I", "II"))).version()).isEqualTo(1);
        assertThatThrownBy(() -> service.create("a", draft("phase", FieldType.TEXT, List.of()))).hasMessageContaining("existe déjà");
        assertThatThrownBy(() -> service.create("a", new FieldDefinition(null, null, "UNKNOWN", "x1", "L", null, FieldType.TEXT,
            false, List.of(), null, 0, false, true, Set.of(), Set.of(), false, 1, null))).hasMessageContaining("Type d'objet");
    }

    @Test
    void invalidRegexAndBoundsAreRejected() {
        var bad = new FieldDefinition(null, null, "STUDY", "code", "L", null, FieldType.TEXT, false, List.of(),
            new FieldRules(null, null, null, null, "[unclosed"), 0, false, true, Set.of(), Set.of(), false, 1, null);
        assertThatThrownBy(() -> service.create("a", bad)).hasMessageContaining("régulière");
    }

    @Test
    void systemFieldCannotBeDeactivatedOrRetyped() {
        var sys = service.list("a", "STUDY").get(0);
        assertThatThrownBy(() -> service.deactivate("a", sys.id())).hasMessageContaining("système");
        var upd = service.update("a", sys.id(), new FieldDefinition(sys.id(), null, null, null, "Intitulé", "aide", null, false,
            List.of(), null, 9, false, false, Set.of(), Set.of(), true, 0, null));
        assertThat(upd.label()).isEqualTo("Intitulé");
        assertThat(upd.required()).isTrue();
        assertThat(upd.active()).isTrue();
        assertThat(upd.sensitive()).isFalse();
        assertThat(upd.type()).isEqualTo(FieldType.TEXT);
        assertThat(upd.version()).isEqualTo(2);
    }

    @Test
    void deactivateKeepsDefinitionAndTenantsAreIsolated() {
        var f = service.create("a", draft("phase", FieldType.TEXT, List.of()));
        assertThatThrownBy(() -> service.deactivate("b", f.id())).hasMessageContaining("introuvable");
        service.deactivate("a", f.id());
        var after = repo.findById("a", f.id()).orElseThrow();
        assertThat(after.active()).isFalse();
        assertThat(after.version()).isEqualTo(2);
        assertThatThrownBy(() -> service.create("a", draft("phase", FieldType.TEXT, List.of()))).hasMessageContaining("existe déjà");
    }

    private FieldDefinition draftPrintable(String key, boolean sensitive, boolean printable) {
        return new FieldDefinition(null, null, "STUDY", key, "Libellé", null, FieldType.TEXT, false, List.of(),
            FieldRules.NONE, 5, false, true, Set.of(), Set.of(), sensitive, printable, 1, null);
    }

    @Test
    void printableIsStoredAndKeptByUpdateAndDeactivate() {
        var f = service.create("a", draftPrintable("mention", false, true));
        assertThat(f.printable()).isTrue();
        assertThat(service.create("a", draft("autre", FieldType.TEXT, List.of())).printable()).isFalse();
        var updated = service.update("a", f.id(), draftPrintable("mention", false, false));
        assertThat(updated.printable()).isFalse();
        var again = service.update("a", f.id(), draftPrintable("mention", false, true));
        assertThat(again.printable()).isTrue();
        service.deactivate("a", f.id());
        assertThat(repo.findById("a", f.id()).orElseThrow().printable()).isTrue();
    }

    @Test
    void sensitiveFieldCannotBePrintable() {
        assertThatThrownBy(() -> service.create("a", draftPrintable("secret", true, true)))
            .isInstanceOfSatisfying(FieldException.class, e -> assertThat(e.getStatusCode().value()).isEqualTo(400))
            .hasMessageContaining("sensible");
        var f = service.create("a", draftPrintable("mention", false, true));
        assertThatThrownBy(() -> service.update("a", f.id(), draftPrintable("mention", true, true)))
            .isInstanceOfSatisfying(FieldException.class, e -> assertThat(e.getStatusCode().value()).isEqualTo(400));
        // rendre sensible en retirant imprimable reste possible
        assertThat(service.update("a", f.id(), draftPrintable("mention", true, false)).sensitive()).isTrue();
    }
}
