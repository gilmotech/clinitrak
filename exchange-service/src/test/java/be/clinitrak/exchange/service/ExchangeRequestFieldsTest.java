package be.clinitrak.exchange.service;

import be.clinitrak.exchange.module.TenantModuleDirectory;
import be.clinitrak.fields.CustomFields;
import be.clinitrak.fields.FieldDefinition;
import be.clinitrak.fields.FieldDefinitionService;
import be.clinitrak.fields.FieldException;
import be.clinitrak.fields.FieldRules;
import be.clinitrak.fields.FieldType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Cas externe des champs configurables des demandes d'échange : un champ est invisible pour un externe par défaut,
 * visible/saisissable seulement si son rôle externe est listé explicitement, jamais s'il est sensible.
 */
@DisplayName("ExchangeRequestFields — champs configurables vus par un externe")
class ExchangeRequestFieldsTest {

    static final String COMPANY = "ROLE_EXTERNAL_COMPANY";
    static final String INVESTIGATOR = "ROLE_EXTERNAL_INVESTIGATOR";
    static final String SLUG = "saintluc";
    static final UUID TENANT_UUID = UUID.randomUUID();

    FieldDefinitionService definitions;
    TenantModuleDirectory directory;
    ExchangeRequestFields fields;
    List<FieldDefinition> defs;

    @BeforeEach
    void setUp() {
        definitions = mock(FieldDefinitionService.class);
        directory = mock(TenantModuleDirectory.class);
        fields = new ExchangeRequestFields(definitions, mock(CustomFields.class), directory);
        when(directory.canonicalIdOf(SLUG)).thenReturn(Optional.of(TENANT_UUID.toString()));
        when(directory.canonicalIdOf(TENANT_UUID.toString())).thenReturn(Optional.of(TENANT_UUID.toString()));
        defs = new java.util.ArrayList<>();
        when(definitions.list(eq(TENANT_UUID.toString()), eq("EXCHANGE_REQUEST"))).thenAnswer(i -> defs);
    }

    static FieldDefinition def(String key, boolean required, boolean sensitive, boolean active, Set<String> read, Set<String> write) {
        return new FieldDefinition(UUID.randomUUID(), TENANT_UUID.toString(), "EXCHANGE_REQUEST", key, "Libellé " + key, null,
            FieldType.TEXT, required, List.of(), FieldRules.NONE, 10, false, active, read, write, sensitive, 1, null);
    }

    static Map<String, Object> stored(Object... kv) {
        Map<String, Object> m = new HashMap<>();
        for (int i = 0; i < kv.length; i += 2) {
            m.put((String) kv[i], kv[i + 1]);
        }
        return m;
    }

    @Test
    @DisplayName("par défaut (listes de rôles vides) : aucun champ visible ni saisissable par un externe")
    void invisibleByDefault() {
        defs.add(def("ref_promoteur", false, false, true, Set.of(), Set.of()));

        assertThat(fields.readExternal(stored("ref_promoteur", "X-1"), SLUG, Set.of(COMPANY))).isEmpty();
        assertThat(fields.definitionsForExternal(SLUG, Set.of(COMPANY))).isEmpty();
        assertThatThrownBy(() -> fields.writeExternal(null, stored("ref_promoteur", "X-1"), SLUG, Set.of(COMPANY)))
            .isInstanceOf(FieldException.class).hasMessageContaining("champ inconnu");
    }

    @Test
    @DisplayName("champ explicitement ouvert au rôle : lu et écrit ; un autre rôle externe ne le voit pas")
    void explicitlyOpenedField() {
        defs.add(def("ref_promoteur", false, false, true, Set.of(COMPANY), Set.of(COMPANY)));

        assertThat(fields.readExternal(stored("ref_promoteur", "X-1"), SLUG, Set.of(COMPANY)))
            .containsEntry("ref_promoteur", "X-1");
        assertThat(fields.writeExternal(null, stored("ref_promoteur", "X-2"), SLUG, Set.of(COMPANY)))
            .containsEntry("ref_promoteur", "X-2");
        var visible = fields.definitionsForExternal(SLUG, Set.of(COMPANY));
        assertThat(visible).singleElement().satisfies(d -> {
            assertThat(d.fieldKey()).isEqualTo("ref_promoteur");
            assertThat(d.writable()).isTrue();
        });

        assertThat(fields.readExternal(stored("ref_promoteur", "X-1"), SLUG, Set.of(INVESTIGATOR))).isEmpty();
        assertThat(fields.definitionsForExternal(SLUG, Set.of(INVESTIGATOR))).isEmpty();
        assertThatThrownBy(() -> fields.writeExternal(null, stored("ref_promoteur", "X"), SLUG, Set.of(INVESTIGATOR)))
            .isInstanceOf(FieldException.class);
    }

    @Test
    @DisplayName("champ lisible mais non saisissable : lecture seule pour l'externe")
    void readOnlyForExternal() {
        defs.add(def("avis_interne", false, false, true, Set.of(COMPANY), Set.of("ROLE_CTC_MANAGER")));

        assertThat(fields.readExternal(stored("avis_interne", "ok"), SLUG, Set.of(COMPANY))).containsKey("avis_interne");
        assertThat(fields.definitionsForExternal(SLUG, Set.of(COMPANY))).singleElement()
            .satisfies(d -> assertThat(d.writable()).isFalse());
        assertThatThrownBy(() -> fields.writeExternal(null, stored("avis_interne", "hack"), SLUG, Set.of(COMPANY)))
            .isInstanceOf(FieldException.class);
    }

    @Test
    @DisplayName("champ sensible : jamais exposé ni écrit par un externe, même listé explicitement")
    void sensitiveNeverExposed() {
        defs.add(def("donnee_sensible", false, true, true, Set.of(COMPANY), Set.of(COMPANY)));

        assertThat(fields.readExternal(stored("donnee_sensible", "secret"), SLUG, Set.of(COMPANY))).isEmpty();
        assertThat(fields.definitionsForExternal(SLUG, Set.of(COMPANY))).isEmpty();
        assertThatThrownBy(() -> fields.writeExternal(null, stored("donnee_sensible", "secret"), SLUG, Set.of(COMPANY)))
            .isInstanceOf(FieldException.class);
    }

    @Test
    @DisplayName("champ inactif ou réservé à des rôles internes : invisible ; le message d'erreur est identique à un champ inexistant et sans valeur")
    void inactiveAndInternalOnly() {
        defs.add(def("ancien", false, false, false, Set.of(COMPANY), Set.of(COMPANY)));
        defs.add(def("interne", false, false, true, Set.of("ROLE_CTC_MANAGER"), Set.of("ROLE_CTC_MANAGER")));

        assertThat(fields.readExternal(stored("ancien", "a", "interne", "b"), SLUG, Set.of(COMPANY))).isEmpty();
        assertThatThrownBy(() -> fields.writeExternal(null, stored("interne", "valeur-temoin-42"), SLUG, Set.of(COMPANY)))
            .isInstanceOf(FieldException.class)
            .hasMessageContaining("champ inconnu : interne")
            .hasMessageNotContaining("valeur-temoin-42");
    }

    @Test
    @DisplayName("un rôle interne ou ROLE_SUPER_ADMIN passé comme rôle externe n'ouvre rien (liste vide = aucun externe)")
    void nonExternalRolesIgnored() {
        defs.add(def("a", false, false, true, Set.of(), Set.of()));
        defs.add(def("b", false, false, true, Set.of("ROLE_SUPER_ADMIN", "ROLE_CTC_MANAGER"), Set.of("ROLE_SUPER_ADMIN")));

        Set<String> roles = Set.of("ROLE_SUPER_ADMIN", "ROLE_CTC_MANAGER", "ROLE_EXTERNAL");
        assertThat(fields.readExternal(stored("a", "1", "b", "2"), SLUG, roles)).isEmpty();
        assertThat(fields.definitionsForExternal(SLUG, roles)).isEmpty();
        assertThat(fields.writeExternal(stored("a", "1"), null, SLUG, roles)).containsEntry("a", "1");
    }

    @Test
    @DisplayName("l'écriture externe conserve les valeurs internes existantes et impose les champs obligatoires saisissables")
    void preservesInternalValuesAndEnforcesRequired() {
        defs.add(def("ref_promoteur", true, false, true, Set.of(COMPANY), Set.of(COMPANY)));
        defs.add(def("note_interne", true, false, true, Set.of("ROLE_CTC_MANAGER"), Set.of("ROLE_CTC_MANAGER")));

        assertThatThrownBy(() -> fields.writeExternal(null, Map.of(), SLUG, Set.of(COMPANY)))
            .isInstanceOf(FieldException.class).hasMessageContaining("ref_promoteur : valeur obligatoire")
            .hasMessageNotContaining("note_interne");

        Map<String, Object> merged = fields.writeExternal(stored("note_interne", "a suivre", "ref_promoteur", "A"),
            stored("ref_promoteur", "B"), SLUG, Set.of(COMPANY));
        assertThat(merged).containsEntry("ref_promoteur", "B").containsEntry("note_interne", "a suivre");
    }

    @Test
    @DisplayName("tenant inconnu de l'annuaire : aucun champ (fermé par défaut) ; les définitions sont lues sous l'UUID canonique")
    void tenantResolution() {
        defs.add(def("ref_promoteur", false, false, true, Set.of(COMPANY), Set.of(COMPANY)));
        when(directory.canonicalIdOf("autre-hopital")).thenReturn(Optional.empty());

        assertThat(fields.definitionsForExternal("autre-hopital", Set.of(COMPANY))).isEmpty();
        assertThat(fields.readExternal(stored("ref_promoteur", "x"), "autre-hopital", Set.of(COMPANY))).isEmpty();

        fields.definitionsForExternal(SLUG, Set.of(COMPANY));
        verify(definitions, org.mockito.Mockito.atLeastOnce()).list(TENANT_UUID.toString(), "EXCHANGE_REQUEST");
        verify(definitions, org.mockito.Mockito.never()).list(eq(SLUG), any());
    }
}
