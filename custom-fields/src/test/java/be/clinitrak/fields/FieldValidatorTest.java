package be.clinitrak.fields;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FieldValidatorTest {

    private static FieldDefinition def(String key, FieldType type, boolean required, List<String> choices,
                                       FieldRules rules, Set<String> read, Set<String> write) {
        return new FieldDefinition(null, "t", "STUDY", key, key, null, type, required, choices, rules, 0, false, true,
            read, write, false, 1, null);
    }

    private static final List<String> USER = List.of("ROLE_RESEARCHER");

    @Test
    void acceptsValidValuesAndNormalizes() {
        var defs = List.of(
            def("budget", FieldType.NUMBER, false, List.of(), new FieldRules(null, null, BigDecimal.ZERO, new BigDecimal("100"), null), Set.of(), Set.of()),
            def("phase", FieldType.SELECT, true, List.of("I", "II"), FieldRules.NONE, Set.of(), Set.of()),
            def("tags", FieldType.MULTI_SELECT, false, List.of("a", "b"), FieldRules.NONE, Set.of(), Set.of()),
            def("start", FieldType.DATE, false, List.of(), FieldRules.NONE, Set.of(), Set.of()));
        Map<String, Object> out = FieldValidator.apply(defs, null,
            Map.of("budget", 12.5, "phase", "II", "tags", List.of("a", "a", "b"), "start", "2026-03-01"), USER);
        assertThat(out).containsEntry("phase", "II").containsEntry("start", "2026-03-01");
        assertThat(out.get("tags")).isEqualTo(List.of("a", "b"));
        assertThat(out.get("budget")).isEqualTo(new BigDecimal("12.5"));
    }

    @Test
    void rejectsInvalidValuesWithoutEchoingThem() {
        var defs = List.of(
            def("budget", FieldType.NUMBER, false, List.of(), new FieldRules(null, null, null, new BigDecimal("10"), null), Set.of(), Set.of()),
            def("code", FieldType.TEXT, false, List.of(), new FieldRules(null, null, null, null, "[A-Z]{3}"), Set.of(), Set.of()));
        assertThatThrownBy(() -> FieldValidator.apply(defs, null, Map.of("budget", 11, "code", "secret-value", "nope", 1), USER))
            .isInstanceOf(FieldException.class)
            .hasMessageContaining("budget").hasMessageContaining("code").hasMessageContaining("champ inconnu : nope")
            .hasMessageNotContaining("secret-value");
    }

    @Test
    void requiredFieldsAreEnforcedOnMergedResult() {
        var defs = List.of(def("phase", FieldType.TEXT, true, List.of(), FieldRules.NONE, Set.of(), Set.of()));
        assertThatThrownBy(() -> FieldValidator.apply(defs, null, Map.of(), USER)).hasMessageContaining("obligatoire");
        assertThat(FieldValidator.apply(defs, Map.of("phase", "x"), Map.of(), USER)).containsEntry("phase", "x");
        assertThatThrownBy(() -> FieldValidator.apply(defs, Map.of("phase", "x"), java.util.Collections.singletonMap("phase", null), USER))
            .hasMessageContaining("obligatoire");
    }

    @Test
    void writeRolesRestrictModificationAndSuperAdminBypasses() {
        var defs = List.of(def("note", FieldType.TEXT, false, List.of(), FieldRules.NONE, Set.of(), Set.of("ROLE_DATA_MANAGER")));
        assertThatThrownBy(() -> FieldValidator.apply(defs, null, Map.of("note", "a"), USER)).hasMessageContaining("non modifiable");
        assertThat(FieldValidator.apply(defs, null, Map.of("note", "a"), List.of("ROLE_DATA_MANAGER"))).containsKey("note");
        assertThat(FieldValidator.apply(defs, null, Map.of("note", "a"), List.of("ROLE_SUPER_ADMIN"))).containsKey("note");
    }

    @Test
    void readableHidesRestrictedInactiveAndSystemFields() {
        var restricted = def("secret", FieldType.TEXT, false, List.of(), FieldRules.NONE, Set.of("ROLE_DATA_MANAGER"), Set.of());
        var open = def("open", FieldType.TEXT, false, List.of(), FieldRules.NONE, Set.of(), Set.of());
        var inactive = new FieldDefinition(null, "t", "STUDY", "old", "old", null, FieldType.TEXT, false, List.of(),
            FieldRules.NONE, 0, false, false, Set.of(), Set.of(), false, 1, null);
        var values = Map.<String, Object>of("secret", "s", "open", "o", "old", "x", "orphan", "y");
        assertThat(FieldValidator.readable(List.of(restricted, open, inactive), values, USER)).containsOnlyKeys("open");
        assertThat(FieldValidator.readable(List.of(restricted, open, inactive), values, List.of("ROLE_DATA_MANAGER")))
            .containsOnlyKeys("open", "secret");
    }

    @Test
    void inactiveFieldRefusesWrites() {
        var inactive = new FieldDefinition(null, "t", "STUDY", "old", "old", null, FieldType.TEXT, false, List.of(),
            FieldRules.NONE, 0, false, false, Set.of(), Set.of(), false, 1, null);
        assertThatThrownBy(() -> FieldValidator.apply(List.of(inactive), null, Map.of("old", "v"), USER))
            .hasMessageContaining("champ inconnu");
    }

    @Test
    void sensitiveFieldNeedsAdminOrExplicitRole() {
        var open = new FieldDefinition(null, "t", "STUDY", "dx", "dx", null, FieldType.TEXT, false, List.of(),
            FieldRules.NONE, 0, false, true, Set.of(), Set.of(), true, 1, null);
        var explicit = new FieldDefinition(null, "t", "STUDY", "dx", "dx", null, FieldType.TEXT, false, List.of(),
            FieldRules.NONE, 0, false, true, Set.of("ROLE_DPO"), Set.of("ROLE_DPO"), true, 1, null);
        assertThat(FieldValidator.canRead(open, USER)).isFalse();
        assertThat(FieldValidator.canWrite(open, USER)).isFalse();
        assertThat(FieldValidator.canRead(open, List.of("ROLE_ADMIN_TENANT"))).isTrue();
        assertThat(FieldValidator.canWrite(open, List.of("ROLE_SUPER_ADMIN"))).isTrue();
        assertThat(FieldValidator.canRead(explicit, List.of("ROLE_DPO"))).isTrue();
        assertThat(FieldValidator.canWrite(explicit, USER)).isFalse();
    }
}
