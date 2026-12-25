package be.clinitrak.fields;

import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class PrintableFieldTest {

    private static FieldDefinition def(String key, FieldType type, boolean printable, boolean sensitive, boolean active,
                                       boolean system, Set<String> read) {
        return new FieldDefinition(null, "t", "INVOICE", key, "L-" + key, null, type, false, List.of(), FieldRules.NONE, 0,
            system, active, read, Set.of(), sensitive, printable, 1, null);
    }

    private static FieldDefinition printable(String key, FieldType type) {
        return def(key, type, true, false, true, false, Set.of());
    }

    @Test
    void formatsBooleansListsAndNumbers() {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("yes", true);
        v.put("no", false);
        v.put("multi", List.of("a", "b"));
        v.put("big", new java.math.BigDecimal("1E+7"));
        v.put("dbl", 12.50d);
        v.put("int", 3);
        v.put("zero", new java.math.BigDecimal("0.00"));
        v.put("txt", "bonjour");
        v.put("date", "2026-03-01");
        var defs = List.of(printable("yes", FieldType.BOOLEAN), printable("no", FieldType.BOOLEAN),
            printable("multi", FieldType.MULTI_SELECT), printable("big", FieldType.NUMBER), printable("dbl", FieldType.NUMBER),
            printable("int", FieldType.NUMBER), printable("zero", FieldType.NUMBER), printable("txt", FieldType.TEXT),
            printable("date", FieldType.DATE));
        var out = PrintableField.select(defs, v, Set.of());
        assertThat(out).extracting(PrintableField::value)
            .containsExactly("Oui", "Non", "a, b", "10000000", "12.5", "3", "0", "bonjour", "01/03/2026");
        assertThat(out.get(0).label()).isEqualTo("L-yes");
    }

    @Test
    void keepsOnlyPrintableActiveNonSensitiveReadableFilledFieldsInOrder() {
        var defs = List.of(
            printable("first", FieldType.TEXT),
            def("hidden", FieldType.TEXT, false, false, true, false, Set.of()),
            def("old", FieldType.TEXT, true, false, false, false, Set.of()),
            def("secret", FieldType.TEXT, true, true, true, false, Set.of()),
            def("native", FieldType.TEXT, true, false, true, true, Set.of()),
            def("restricted", FieldType.TEXT, true, false, true, false, Set.of("ROLE_X")),
            printable("empty", FieldType.TEXT),
            printable("blank", FieldType.TEXT),
            printable("last", FieldType.TEXT));
        Map<String, Object> v = new LinkedHashMap<>();
        for (String k : List.of("first", "hidden", "old", "secret", "native", "restricted", "blank", "last")) {
            v.put(k, k.equals("blank") ? "  " : "v-" + k);
        }
        assertThat(PrintableField.select(defs, v, Set.of())).extracting(PrintableField::label)
            .containsExactly("L-first", "L-last");
        assertThat(PrintableField.select(defs, v, Set.of("ROLE_X"))).extracting(PrintableField::label)
            .containsExactly("L-first", "L-restricted", "L-last");
        assertThat(PrintableField.select(defs, Map.of(), Set.of())).isEmpty();
        assertThat(PrintableField.select(defs, null, Set.of())).isEmpty();
    }

    @Test
    void formatsDatesAsDayMonthYearAndKeepsUnparsableValues() {
        var defs = List.of(printable("d", FieldType.DATE), printable("bad", FieldType.DATE), printable("txt", FieldType.TEXT));
        var out = PrintableField.select(defs, Map.of("d", "2026-12-05", "bad", "bientôt", "txt", "2026-12-05"), Set.of());
        assertThat(out).extracting(PrintableField::value).containsExactly("05/12/2026", "bientôt", "2026-12-05");
    }
}
