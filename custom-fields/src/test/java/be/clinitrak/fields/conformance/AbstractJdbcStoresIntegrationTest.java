package be.clinitrak.fields.conformance;

import be.clinitrak.fields.CustomFields;
import be.clinitrak.fields.CustomValuesProperties;
import be.clinitrak.fields.CustomValuesService;
import be.clinitrak.fields.FieldDefinition;
import be.clinitrak.fields.FieldDefinitionService;
import be.clinitrak.fields.FieldException;
import be.clinitrak.fields.FieldRules;
import be.clinitrak.fields.FieldType;
import be.clinitrak.fields.JdbcCustomValuesStore;
import be.clinitrak.fields.JdbcFieldDefinitionRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Tests d'intégration SQL (PostgreSQL réel) de {@link JdbcCustomValuesStore} et {@link JdbcFieldDefinitionRepository},
 * à exécuter sur la <b>vraie base migrée par Liquibase</b> d'un service hôte.
 *
 * <p>Cette classe ne démarre aucun conteneur : la sous-classe du service porte {@code @Testcontainers(disabledWithoutDocker = true)}
 * et un {@code @Container} PostgreSQL 16, applique les migrations du service (voir {@link #dataSource()}) puis fournit la table
 * testée et la façon d'y insérer une ligne. Sans Docker, la sous-classe est ignorée ; elle compile toujours.
 *
 * <p>Couvre : écriture/lecture JSONB, recherche {@code ->>} (paramètres liés), {@code findMany}, garde d'état, suppression
 * logique, isolation par tenant, verrou de version incrémenté, définitions (aller-retour complet, version, unicité, contraintes).
 */
public abstract class AbstractJdbcStoresIntegrationTest {

    private final ObjectMapper mapper = JsonMapper.builder().build();
    private JdbcClient jdbc;
    private JdbcCustomValuesStore store;
    private JdbcFieldDefinitionRepository repository;
    /** Deux tenants au format UUID (accepté par les colonnes {@code tenant_id} de type UUID comme VARCHAR). */
    protected final String tenantA = UUID.randomUUID().toString();
    /** Second tenant, pour les tests d'isolation. */
    protected final String tenantB = UUID.randomUUID().toString();

    /** @return la base migrée (Liquibase déjà appliqué avec le changelog du service) */
    protected abstract DataSource dataSource();

    /** @return table testée (celle déclarée dans {@code clinitrak.fields.tables}) */
    protected abstract String table();

    /** @return type d'objet de la table testée */
    protected abstract String objectType();

    /** @return colonne de garde d'état, ex. {@code status} */
    protected abstract String guardColumn();

    /** @return valeur de garde pour laquelle l'écriture est permise, ex. {@code DRAFT} */
    protected abstract String openGuardValue();

    /** @return valeur de garde pour laquelle l'écriture est refusée, ex. {@code ISSUED} */
    protected abstract String lockedGuardValue();

    /** @return colonne du verrou de version ({@code version} ou {@code version_lock}) */
    protected abstract String versionColumn();

    /**
     * Insère une ligne minimale valide dans la table testée.
     *
     * @param jdbc       client JDBC
     * @param id         identifiant
     * @param tenantId   tenant propriétaire
     * @param guardValue valeur initiale de la colonne de garde
     */
    protected abstract void insertRow(JdbcClient jdbc, UUID id, String tenantId, String guardValue);

    /**
     * Supprime logiquement une ligne (colonne {@code deleted} ou {@code deleted_at}).
     *
     * @param jdbc client JDBC
     * @param id   identifiant
     */
    protected abstract void softDelete(JdbcClient jdbc, UUID id);

    /** Prépare les accès JDBC et vide les tables de test. */
    @BeforeEach
    public void connect() {
        jdbc = JdbcClient.create(dataSource());
        store = new JdbcCustomValuesStore(jdbc, mapper);
        repository = new JdbcFieldDefinitionRepository(jdbc, mapper);
        jdbc.sql("DELETE FROM field_definitions").update();
    }

    /** Vide le contexte de sécurité. */
    @AfterEach
    public void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    private UUID newRow(String tenant, String guard) {
        UUID id = UUID.randomUUID();
        insertRow(jdbc, id, tenant, guard);
        return id;
    }

    private long version(UUID id) {
        return jdbc.sql("SELECT " + versionColumn() + " FROM " + table() + " WHERE id = :id").param("id", id)
            .query(Long.class).single();
    }

    private Map<String, Object> mapOf(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) {
            m.put((String) kv[i], kv[i + 1]);
        }
        return m;
    }

    // ---------------------------------------------------------------- migrations

    /** Les migrations du service créent les colonnes et index attendus (JSONB, GIN, définitions). */
    @Test
    public void migrationsCreateJsonbColumnAndDefinitionsTable() {
        assertThat(jdbc.sql("SELECT data_type FROM information_schema.columns WHERE table_schema = current_schema() "
            + "AND table_name = :t AND column_name = 'custom_fields'").param("t", table()).query(String.class).single())
            .isEqualTo("jsonb");
        assertThat(jdbc.sql("SELECT COUNT(*) FROM pg_indexes WHERE schemaname = current_schema() AND tablename = :t "
            + "AND indexdef ILIKE '%USING gin (custom_fields)%'").param("t", table()).query(Long.class).single())
            .isGreaterThanOrEqualTo(1);
        assertThat(jdbc.sql("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = current_schema() "
            + "AND table_name = 'field_definitions'").query(Long.class).single()).isEqualTo(1);
    }

    /** Une table sans {@code custom_fields} est refusée avec un message explicite (migration manquante). */
    @Test
    public void tableWithoutCustomFieldsColumnIsRejected() {
        assertThatThrownBy(() -> store.find("field_definitions", UUID.randomUUID(), tenantA, null))
            .isInstanceOf(IllegalStateException.class).hasMessageContaining("custom_fields");
    }

    // ---------------------------------------------------------------- valeurs : JdbcCustomValuesStore

    /** Écriture puis relecture JSONB : types, accents, guillemets, listes imbriquées ; la colonne est un objet JSONB. */
    @Test
    public void writesAndReadsJsonbValues() {
        UUID id = newRow(tenantA, openGuardValue());
        assertThat(store.find(table(), id, tenantA, null)).get().extracting(r -> r.values()).isEqualTo(Map.of());
        Map<String, Object> values = mapOf("txt", "L'été \"cité\" \\ é€ 日本", "num", 12.5, "flag", true, "multi", List.of("x", "y"));
        assertThat(store.update(table(), id, tenantA, values, null, List.of())).isTrue();
        var row = store.find(table(), id, tenantA, null).orElseThrow();
        assertThat(row.values()).containsEntry("txt", "L'été \"cité\" \\ é€ 日本").containsEntry("flag", true)
            .containsEntry("multi", List.of("x", "y"));
        assertThat(((Number) row.values().get("num")).doubleValue()).isEqualTo(12.5);
        assertThat(jdbc.sql("SELECT jsonb_typeof(custom_fields) FROM " + table() + " WHERE id = :id").param("id", id)
            .query(String.class).single()).isEqualTo("object");
        assertThat(store.update(table(), id, tenantA, Map.of(), null, List.of())).isTrue();
        assertThat(store.find(table(), id, tenantA, null).orElseThrow().values()).isEmpty();
    }

    /** Recherche {@code custom_fields ->> clé = valeur} : texte exact, tri stable, pagination, paramètres liés. */
    @Test
    public void searchesByKeyWithBoundParametersAndPaging() {
        List<UUID> ids = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            UUID id = newRow(tenantA, openGuardValue());
            ids.add(id);
            store.update(table(), id, tenantA, mapOf("code", "ABC", "num", 12.5, "flag", true, "n", i), null, List.of());
        }
        UUID other = newRow(tenantA, openGuardValue());
        store.update(table(), other, tenantA, mapOf("code", "XYZ"), null, List.of());
        UUID foreign = newRow(tenantB, openGuardValue());
        store.update(table(), foreign, tenantB, mapOf("code", "ABC"), null, List.of());

        List<UUID> all = store.searchIds(table(), tenantA, "code", "ABC", 0, 50);
        assertThat(all).containsExactlyInAnyOrderElementsOf(ids); // ordre = celui de PostgreSQL (uuid non signé), pas celui de UUID.compareTo
        assertThat(store.searchIds(table(), tenantA, "num", "12.5", 0, 50)).hasSize(5);
        assertThat(store.searchIds(table(), tenantA, "flag", "true", 0, 50)).hasSize(5);
        assertThat(store.searchIds(table(), tenantA, "code", "XYZ", 0, 50)).containsExactly(other);
        assertThat(store.searchIds(table(), tenantA, "code", "abc", 0, 50)).as("comparaison exacte, sensible à la casse").isEmpty();
        assertThat(store.searchIds(table(), tenantA, "code", "ABC", 2, 2)).containsExactlyElementsOf(all.subList(2, 4));
        assertThat(store.searchIds(table(), tenantB, "code", "ABC", 0, 50)).containsExactly(foreign);
        assertThat(store.searchIds(table(), tenantA, "x') OR ('1'='1", "ABC", 0, 50)).isEmpty();
        assertThat(store.searchIds(table(), tenantA, "code", "' OR '1'='1", 0, 50)).isEmpty();
    }

    /** {@code findMany} : lignes du tenant seulement, supprimées et inconnues omises, liste vide acceptée. */
    @Test
    public void findManyReturnsOnlyVisibleRowsOfTheTenant() {
        UUID a = newRow(tenantA, openGuardValue());
        UUID b = newRow(tenantA, openGuardValue());
        UUID gone = newRow(tenantA, openGuardValue());
        UUID foreign = newRow(tenantB, openGuardValue());
        store.update(table(), a, tenantA, mapOf("k", "a"), null, List.of());
        store.update(table(), b, tenantA, mapOf("k", "b"), null, List.of());
        softDelete(jdbc, gone);
        Map<UUID, Map<String, Object>> found = store.findMany(table(), List.of(a, b, gone, foreign, UUID.randomUUID()), tenantA);
        assertThat(found).containsOnlyKeys(a, b);
        assertThat(found.get(a)).containsEntry("k", "a");
        assertThat(store.findMany(table(), List.of(), tenantA)).isEmpty();
    }

    /** La garde d'état est appliquée dans l'UPDATE lui-même : état verrouillé = aucune ligne modifiée. */
    @Test
    public void stateGuardIsEnforcedByTheUpdate() {
        UUID open = newRow(tenantA, openGuardValue());
        UUID locked = newRow(tenantA, lockedGuardValue());
        assertThat(store.find(table(), open, tenantA, guardColumn()).orElseThrow().guardValue()).isEqualTo(openGuardValue());
        assertThat(store.find(table(), locked, tenantA, guardColumn()).orElseThrow().guardValue()).isEqualTo(lockedGuardValue());
        assertThat(store.update(table(), open, tenantA, mapOf("k", "v"), guardColumn(), List.of(openGuardValue()))).isTrue();
        assertThat(store.update(table(), locked, tenantA, mapOf("k", "v"), guardColumn(), List.of(openGuardValue()))).isFalse();
        assertThat(store.find(table(), locked, tenantA, null).orElseThrow().values()).isEmpty();
        assertThat(store.update(table(), locked, tenantA, mapOf("k", "v"), guardColumn(),
            List.of(openGuardValue(), lockedGuardValue()))).isTrue();
    }

    /** Suppression logique : la ligne n'est plus lue, modifiée, exportée ni trouvée. */
    @Test
    public void softDeletedRowsAreInvisible() {
        UUID id = newRow(tenantA, openGuardValue());
        store.update(table(), id, tenantA, mapOf("code", "DEL"), null, List.of());
        softDelete(jdbc, id);
        assertThat(store.find(table(), id, tenantA, null)).isEmpty();
        assertThat(store.update(table(), id, tenantA, mapOf("code", "NEW"), null, List.of())).isFalse();
        assertThat(store.findMany(table(), List.of(id), tenantA)).isEmpty();
        assertThat(store.searchIds(table(), tenantA, "code", "DEL", 0, 10)).isEmpty();
    }

    /** Un tenant ne lit ni ne modifie la ligne d'un autre. */
    @Test
    public void tenantsAreIsolated() {
        UUID id = newRow(tenantA, openGuardValue());
        store.update(table(), id, tenantA, mapOf("k", "secret"), null, List.of());
        assertThat(store.find(table(), id, tenantB, null)).isEmpty();
        assertThat(store.update(table(), id, tenantB, mapOf("k", "pirate"), null, List.of())).isFalse();
        assertThat(store.find(table(), id, tenantA, null).orElseThrow().values()).containsEntry("k", "secret");
    }

    /** Verrou de version : +1 par écriture réussie, inchangé après un refus (garde, tenant, ligne supprimée). */
    @Test
    public void versionLockIsBumpedByEachSuccessfulWriteOnly() {
        UUID id = newRow(tenantA, openGuardValue());
        long v0 = version(id);
        store.update(table(), id, tenantA, mapOf("k", "1"), null, List.of());
        assertThat(version(id)).isEqualTo(v0 + 1);
        store.update(table(), id, tenantA, mapOf("k", "2"), null, List.of());
        assertThat(version(id)).isEqualTo(v0 + 2);
        store.update(table(), id, tenantB, mapOf("k", "3"), null, List.of());
        store.update(table(), id, tenantA, mapOf("k", "4"), guardColumn(), List.of("NOT_THE_STATE"));
        assertThat(version(id)).isEqualTo(v0 + 2);
    }

    // ---------------------------------------------------------------- définitions : JdbcFieldDefinitionRepository

    private FieldDefinition definition(String tenant, String key, int order) {
        return new FieldDefinition(null, tenant, objectType(), key, "Libellé " + key, "Aide", FieldType.SELECT, true,
            List.of("a", "b é"), new FieldRules(2, 40, new BigDecimal("0.5"), new BigDecimal("99.25"), "^[a-z]+$"), order,
            false, true, Set.of("ROLE_X"), Set.of("ROLE_Y"), true, 1, null);
    }

    /** Aller-retour complet d'une définition (JSONB : choix, règles, rôles) et recherche par id/clé/tenant. */
    @Test
    public void definitionRoundTripsThroughJsonb() {
        FieldDefinition saved = repository.insert(definition(tenantA, "round_trip", 3));
        assertThat(saved.id()).isNotNull();
        assertThat(saved.version()).isEqualTo(1);
        assertThat(saved.updatedAt()).isNotNull();
        assertThat(saved.tenantId()).isEqualTo(tenantA);
        assertThat(saved.objectType()).isEqualTo(objectType());
        assertThat(saved.label()).isEqualTo("Libellé round_trip");
        assertThat(saved.helpText()).isEqualTo("Aide");
        assertThat(saved.type()).isEqualTo(FieldType.SELECT);
        assertThat(saved.required()).isTrue();
        assertThat(saved.choices()).containsExactly("a", "b é");
        assertThat(saved.rules().minLength()).isEqualTo(2);
        assertThat(saved.rules().maxLength()).isEqualTo(40);
        assertThat(saved.rules().min()).isEqualByComparingTo("0.5");
        assertThat(saved.rules().max()).isEqualByComparingTo("99.25");
        assertThat(saved.rules().pattern()).isEqualTo("^[a-z]+$");
        assertThat(saved.displayOrder()).isEqualTo(3);
        assertThat(saved.systemField()).isFalse();
        assertThat(saved.active()).isTrue();
        assertThat(saved.readRoles()).containsExactly("ROLE_X");
        assertThat(saved.writeRoles()).containsExactly("ROLE_Y");
        assertThat(saved.sensitive()).isTrue();
        assertThat(repository.findById(tenantA, saved.id())).get().extracting(FieldDefinition::fieldKey).isEqualTo("round_trip");
        assertThat(repository.findByKey(tenantA, objectType(), "round_trip")).isPresent();
        assertThat(repository.findById(tenantB, saved.id())).isEmpty();
        assertThat(repository.findByKey(tenantB, objectType(), "round_trip")).isEmpty();
        assertThat(repository.findAll(tenantB, objectType())).isEmpty();
    }

    /** Le drapeau {@code printable} fait l'aller-retour en base et vaut faux par défaut. */
    @Test
    public void definitionPrintableRoundTrips() {
        FieldDefinition plain = repository.insert(new FieldDefinition(null, tenantA, objectType(), "plain_one", "Simple", null,
            FieldType.TEXT, false, List.of(), FieldRules.NONE, 1, false, true, Set.of(), Set.of(), false, 1, null));
        assertThat(plain.printable()).isFalse();
        FieldDefinition print = repository.insert(new FieldDefinition(null, tenantA, objectType(), "print_one", "Imprimable", null,
            FieldType.TEXT, false, List.of(), FieldRules.NONE, 2, false, true, Set.of(), Set.of(), false, true, 1, null));
        assertThat(print.printable()).isTrue();
        FieldDefinition off = repository.update(new FieldDefinition(print.id(), tenantA, objectType(), "print_one", "Imprimable",
            null, FieldType.TEXT, false, List.of(), FieldRules.NONE, 2, false, true, Set.of(), Set.of(), false, false, 1, null));
        assertThat(off.printable()).isFalse();
    }

    /** Mise à jour : champs modifiés, version +1 à chaque fois, clé et type inchangés. */
    @Test
    public void definitionUpdateBumpsVersion() {
        FieldDefinition saved = repository.insert(definition(tenantA, "to_update", 1));
        FieldDefinition changed = new FieldDefinition(saved.id(), tenantA, objectType(), "to_update", "Autre libellé", null,
            FieldType.SELECT, false, List.of("z"), FieldRules.NONE, 9, false, false, Set.of(), Set.of(), false, saved.version(), null);
        FieldDefinition updated = repository.update(changed);
        assertThat(updated.version()).isEqualTo(2);
        assertThat(updated.label()).isEqualTo("Autre libellé");
        assertThat(updated.active()).isFalse();
        assertThat(updated.choices()).containsExactly("z");
        assertThat(updated.readRoles()).isEmpty();
        assertThat(repository.update(changed).version()).isEqualTo(3);
        assertThat(updated.fieldKey()).isEqualTo("to_update");
        assertThat(updated.type()).isEqualTo(FieldType.SELECT);
    }

    /** Liste triée par ordre puis clé, filtrée par tenant et type d'objet. */
    @Test
    public void definitionsAreListedInOrderPerTenantAndType() {
        repository.insert(definition(tenantA, "zeta", 1));
        repository.insert(definition(tenantA, "beta", 2));
        repository.insert(definition(tenantA, "alpha", 2));
        repository.insert(definition(tenantB, "other_tenant", 1));
        assertThat(repository.findAll(tenantA, objectType())).extracting(FieldDefinition::fieldKey)
            .containsExactly("zeta", "alpha", "beta");
        assertThat(repository.findAll(tenantA, "NOT_THIS_TYPE")).isEmpty();
    }

    /** Les contraintes de la base refusent une clé en double et une clé ou un type mal formés. */
    @Test
    public void databaseConstraintsRejectDuplicatesAndMalformedKeys() {
        repository.insert(definition(tenantA, "dup_key", 1));
        assertThatThrownBy(() -> repository.insert(definition(tenantA, "dup_key", 2)))
            .isInstanceOf(DataIntegrityViolationException.class);
        repository.insert(definition(tenantB, "dup_key", 1));
        assertThatThrownBy(() -> repository.insert(definition(tenantA, "Bad-Key", 1)))
            .isInstanceOf(DataIntegrityViolationException.class);
    }

    /** Chaîne complète sur la vraie base : définitions, écriture, filtrage par rôle, désactivation sans perte, recherche. */
    @Test
    public void fullChainOnRealDatabase() {
        String tenant = tenantA;
        var definitions = new FieldDefinitionService(repository, List.of(), Set.of(objectType()));
        var props = new CustomValuesProperties(Map.of(objectType(), table()), Map.of(objectType(), "ROLE_CONFORMANCE_WRITER"),
            Map.of(objectType(), guardColumn() + "=" + openGuardValue()));
        var service = new CustomValuesService(store, new CustomFields(definitions, () -> tenant), () -> tenant, props);
        definitions.create(tenant, new FieldDefinition(null, null, objectType(), "po_number", "N° bon", null, FieldType.TEXT, false,
            List.of(), FieldRules.NONE, 1, false, true, Set.of(), Set.of(), false, 1, null));
        definitions.create(tenant, new FieldDefinition(null, null, objectType(), "diagnosis", "Diagnostic", null, FieldType.TEXT,
            false, List.of(), FieldRules.NONE, 2, false, true, Set.of(), Set.of(), true, 1, null));
        UUID id = newRow(tenant, openGuardValue());

        as("ROLE_ADMIN_TENANT");
        service.write(objectType(), id, mapOf("po_number", "PO-1", "diagnosis", "confidentiel"), List.of("ROLE_ADMIN_TENANT"));
        assertThat(service.read(objectType(), id)).containsEntry("po_number", "PO-1").containsEntry("diagnosis", "confidentiel");
        as("ROLE_CONFORMANCE_WRITER");
        assertThat(service.read(objectType(), id)).containsEntry("po_number", "PO-1").doesNotContainKey("diagnosis");
        service.write(objectType(), id, mapOf("po_number", "PO-2"), List.of("ROLE_CONFORMANCE_WRITER"));
        assertThat(store.find(table(), id, tenant, null).orElseThrow().values()).containsEntry("diagnosis", "confidentiel");
        assertThat(service.search(objectType(), "po_number", "PO-2", 0, 10).ids()).containsExactly(id);
        assertThatThrownBy(() -> service.write(objectType(), id, mapOf("po_number", 12), List.of("ROLE_CONFORMANCE_WRITER")))
            .isInstanceOf(FieldException.class);

        FieldDefinition po = repository.findByKey(tenant, objectType(), "po_number").orElseThrow();
        definitions.deactivate(tenant, po.id());
        assertThat(service.read(objectType(), id)).doesNotContainKey("po_number");
        assertThat(store.find(table(), id, tenant, null).orElseThrow().values()).containsEntry("po_number", "PO-2");
    }

    private static void as(String... roles) {
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("u", "p", roles));
    }
}
