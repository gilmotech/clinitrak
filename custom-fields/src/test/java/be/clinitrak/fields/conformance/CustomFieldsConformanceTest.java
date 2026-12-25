package be.clinitrak.fields.conformance;

import be.clinitrak.fields.CustomFields;
import be.clinitrak.fields.CustomValuesProperties;
import be.clinitrak.fields.CustomValuesService;
import be.clinitrak.fields.FieldDefinition;
import be.clinitrak.fields.FieldDefinitionService;
import be.clinitrak.fields.FieldException;
import be.clinitrak.fields.FieldRules;
import be.clinitrak.fields.FieldType;
import be.clinitrak.fields.FieldValidator;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.ConfigurationPropertySources;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.io.IOException;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Test de conformité réutilisable : prouve, pour un service hôte, que le branchement d'un type d'objet aux champs
 * configurables respecte le contrat (définitions, écriture valide et invalide, lecture filtrée par rôle, valeurs
 * conservées à la mise à jour, aucun écho de valeur dans les erreurs, champ sensible masqué, garde d'état, tenant, limites).
 *
 * <p><b>Sans base ni contexte Spring</b> : le test lit le vrai {@code application.yml} du service (tables, rôles d'écriture,
 * garde d'état de {@code clinitrak.fields}) et construit la vraie chaîne {@link CustomValuesService} sur des stockages en
 * mémoire. Il ne remplace pas les tests d'intégration SQL (voir {@code JdbcStoresIntegrationTest}).
 *
 * <p>Usage dans un service (dépendance {@code be.clinitrak:custom-fields} de type {@code test-jar}, portée test) :
 * <pre>{@code
 * class InvoiceFieldsConformanceTest extends CustomFieldsConformanceTest {
 *     protected String objectType() { return "INVOICE"; }
 *     protected String lockedGuardValue() { return "ISSUED"; }   // null si l'objet n'a pas de garde d'état
 * }
 * }</pre>
 */
public abstract class CustomFieldsConformanceTest {

    /** Rôle sans aucun droit particulier (ni écriture sur l'objet, ni lecture des champs restreints). */
    protected static final String OUTSIDER = "ROLE_CONFORMANCE_OUTSIDER";
    /** Rôle explicitement autorisé sur les champs restreints du test. */
    private static final String RESTRICTED_READER = "ROLE_CONFORMANCE_READER";
    private static final String ADMIN = "ROLE_ADMIN_TENANT";
    private static final String SUPER = "ROLE_SUPER_ADMIN";
    private static final String TENANT = "tenant-a";
    /** Changelog Liquibase livré par la bibliothèque (chemin classpath). */
    private static final String LIBRARY_CHANGELOG = "db/changelog/custom-fields/field_definitions.sql";
    /** Master Liquibase attendu dans le service hôte. */
    private static final String HOST_MASTER_CHANGELOG = "db/changelog/db.changelog-master.xml";
    private static final String CANARY = "CANARY-valeur-confidentielle-7f3a91";

    private MemoryFieldDefinitionRepository repo;
    private MemoryCustomValuesStore store;
    private FieldDefinitionService definitions;
    private CustomValuesService service;
    private CustomValuesProperties properties;
    private String tenant = TENANT;
    private final UUID objectId = UUID.randomUUID();

    /** @return le type d'objet à vérifier (clé de {@code clinitrak.fields.tables}) */
    protected abstract String objectType();

    /**
     * @return une valeur de la colonne de garde pour laquelle l'écriture doit être refusée (ex. {@code ISSUED}), ou null
     *         si l'objet n'a pas de garde d'état ; si le {@code application.yml} déclare une garde, elle est obligatoire
     */
    protected String lockedGuardValue() {
        return null;
    }

    /** @return emplacement du fichier de configuration du service dans le classpath */
    protected String configurationLocation() {
        return "application.yml";
    }

    /** @return master Liquibase du service hôte dans le classpath (à surcharger si le service n'utilise pas l'emplacement standard) */
    protected String masterChangelogLocation() {
        return HOST_MASTER_CHANGELOG;
    }

    private String writerRole() {
        String roles = properties.writeRoles().getOrDefault(objectType(), "");
        return java.util.Arrays.stream(roles.split(",")).map(String::trim).filter(r -> !r.isEmpty())
            .map(r -> r.startsWith("ROLE_") ? r : "ROLE_" + r).findFirst().orElse(ADMIN);
    }

    private String guardColumn() {
        String guard = properties.writeGuards().get(objectType());
        return guard == null || guard.isBlank() ? null : guard.substring(0, guard.indexOf('='));
    }

    private String openGuardValue() {
        String guard = properties.writeGuards().get(objectType());
        return guardColumn() == null ? null : guard.substring(guard.indexOf('=') + 1).split("\\|")[0];
    }

    private void as(String... roles) {
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("u", "p", roles));
    }

    private Map<String, Object> write(Map<String, Object> submitted, String... roles) {
        as(roles);
        return service.write(objectType(), objectId, submitted, List.of(roles));
    }

    private Map<String, Object> read(String... roles) {
        as(roles);
        return service.read(objectType(), objectId);
    }

    private FieldDefinition field(String key, FieldType type, List<String> choices, FieldRules rules, Set<String> read,
                                  Set<String> write, boolean sensitive) {
        return new FieldDefinition(null, null, objectType(), key, "Libellé " + key, null, type, false, choices, rules, 10,
            false, true, read, write, sensitive, 1, null);
    }

    /** Charge la configuration réelle du service et construit la chaîne de services sur des stockages mémoire. */
    @BeforeEach
    public void buildChain() throws IOException {
        List<PropertySource<?>> sources = new YamlPropertySourceLoader().load("application",
            new ClassPathResource(configurationLocation()));
        properties = new Binder(ConfigurationPropertySources.from(sources)).bind("clinitrak.fields", CustomValuesProperties.class)
            .orElseThrow(() -> new AssertionError("clinitrak.fields absent de " + configurationLocation()));
        repo = new MemoryFieldDefinitionRepository();
        store = new MemoryCustomValuesStore();
        definitions = new FieldDefinitionService(repo, List.of(), Set.of(objectType()));
        service = new CustomValuesService(store, new CustomFields(definitions, () -> tenant), () -> tenant, properties);
        store.addRow(objectId, TENANT, openGuardValue());

        definitions.create(TENANT, field("cf_text", FieldType.TEXT, List.of(),
            new FieldRules(null, 20, null, null, null), Set.of(), Set.of(), false));
        definitions.create(TENANT, field("cf_number", FieldType.NUMBER, List.of(),
            new FieldRules(null, null, BigDecimal.ZERO, new BigDecimal(100), null), Set.of(), Set.of(), false));
        definitions.create(TENANT, field("cf_flag", FieldType.BOOLEAN, List.of(), FieldRules.NONE, Set.of(), Set.of(), false));
        definitions.create(TENANT, field("cf_date", FieldType.DATE, List.of(), FieldRules.NONE, Set.of(), Set.of(), false));
        definitions.create(TENANT, field("cf_choice", FieldType.SELECT, List.of("a", "b"), FieldRules.NONE, Set.of(), Set.of(), false));
        definitions.create(TENANT, field("cf_multi", FieldType.MULTI_SELECT, List.of("x", "y"), FieldRules.NONE, Set.of(), Set.of(), false));
        definitions.create(TENANT, field("cf_restricted", FieldType.TEXT, List.of(), FieldRules.NONE,
            Set.of(RESTRICTED_READER), Set.of(RESTRICTED_READER), false));
        definitions.create(TENANT, field("cf_secret", FieldType.TEXT, List.of(), FieldRules.NONE, Set.of(), Set.of(), true));
    }

    /** Vide le contexte de sécurité. */
    @AfterEach
    public void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    /** L'objet est déclaré dans {@code clinitrak.fields} et la configuration est acceptée au démarrage. */
    @Test
    public void objectIsDeclaredInConfiguration() {
        assertThat(properties.tables()).as("table de %s dans clinitrak.fields.tables", objectType()).containsKey(objectType());
        assertThat(properties.tables().get(objectType())).matches("^[a-z][a-z0-9_]*$");
        assertThat(definitions.objectTypes()).contains(objectType());
    }

    /** Création, listing trié, modification (version incrémentée) et désactivation sans perte de valeur. */
    @Test
    public void definitionsLifecycleKeepsStoredValues() {
        List<FieldDefinition> listed = definitions.list(TENANT, objectType());
        assertThat(listed).extracting(FieldDefinition::fieldKey).contains("cf_text", "cf_number", "cf_secret");

        write(Map.of("cf_text", "conservé"), ADMIN);
        FieldDefinition text = listed.stream().filter(d -> d.fieldKey().equals("cf_text")).findFirst().orElseThrow();
        FieldDefinition renamed = definitions.update(TENANT, text.id(), new FieldDefinition(text.id(), TENANT, objectType(),
            "cf_text", "Nouveau libellé", "aide", text.type(), false, List.of(), text.rules(), 3, false, true,
            Set.of(), Set.of(), false, text.version(), null));
        assertThat(renamed.label()).isEqualTo("Nouveau libellé");
        assertThat(renamed.version()).isGreaterThan(text.version());

        definitions.deactivate(TENANT, text.id());
        assertThat(read(ADMIN)).doesNotContainKey("cf_text");
        assertThat(store.values.get(objectId)).containsEntry("cf_text", "conservé");
        assertThatThrownBy(() -> write(Map.of("cf_text", "x"), ADMIN)).isInstanceOf(FieldException.class);

        definitions.update(TENANT, text.id(), new FieldDefinition(text.id(), TENANT, objectType(), "cf_text", "Nouveau libellé",
            null, text.type(), false, List.of(), text.rules(), 3, false, true, Set.of(), Set.of(), false, 1, null));
        assertThat(read(ADMIN)).containsEntry("cf_text", "conservé");
        assertThatThrownBy(() -> definitions.create(TENANT, field("cf_text", FieldType.TEXT, List.of(), FieldRules.NONE,
            Set.of(), Set.of(), false))).isInstanceOf(FieldException.class).extracting("statusCode").isEqualTo(HttpStatus.CONFLICT);
    }

    /** Une valeur valide de chaque type est écrite puis relue telle quelle. */
    @Test
    public void validValuesAreStoredAndReadBack() {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("cf_text", "bonjour");
        values.put("cf_number", 12.5);
        values.put("cf_flag", true);
        values.put("cf_date", "2026-03-01");
        values.put("cf_choice", "a");
        values.put("cf_multi", List.of("x", "y"));
        write(values, writerRole());
        Map<String, Object> back = read(writerRole());
        assertThat(back).containsEntry("cf_text", "bonjour").containsEntry("cf_flag", true)
            .containsEntry("cf_date", "2026-03-01").containsEntry("cf_choice", "a").containsEntry("cf_multi", List.of("x", "y"));
        assertThat(((Number) back.get("cf_number")).doubleValue()).isEqualTo(12.5);
        assertThat(back).doesNotContainKey("cf_secret");
    }

    /** Toute valeur invalide est refusée (400) et le message ne reproduit jamais la valeur soumise. */
    @Test
    public void invalidValuesAreRejectedWithoutEchoingThem() {
        Map<String, Object> bad = new LinkedHashMap<>();
        bad.put("cf_text", CANARY);                       // trop long (20 max)
        bad.put("cf_number", CANARY);                     // pas un nombre
        bad.put("cf_flag", CANARY);                       // pas un booléen
        bad.put("cf_date", CANARY);                       // pas une date
        bad.put("cf_choice", CANARY);                     // hors choix
        bad.put("cf_multi", List.of(CANARY));             // hors choix
        for (Map.Entry<String, Object> e : bad.entrySet()) {
            assertThatThrownBy(() -> write(Map.of(e.getKey(), e.getValue()), writerRole()))
                .as("valeur invalide pour %s", e.getKey())
                .isInstanceOfSatisfying(FieldException.class, ex -> {
                    assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(String.valueOf(ex.getReason())).doesNotContain(CANARY);
                    assertThat(String.valueOf(ex.getMessage())).doesNotContain(CANARY);
                });
        }
        assertThatThrownBy(() -> write(Map.of("cf_number", 101), writerRole())).isInstanceOf(FieldException.class);
        assertThat(store.values.get(objectId)).as("rien n'est enregistré après un refus").isEmpty();
    }

    /** Un champ inconnu ou non modifiable est refusé sans écho de la valeur. */
    @Test
    public void unknownAndForbiddenFieldsAreRejectedWithoutEchoingValues() {
        assertThatThrownBy(() -> write(Map.of("ghost_field", CANARY), writerRole()))
            .isInstanceOfSatisfying(FieldException.class, ex -> assertThat(String.valueOf(ex.getReason())).doesNotContain(CANARY));
        assertThatThrownBy(() -> write(Map.of("cf_restricted", CANARY), writerRole()))
            .isInstanceOfSatisfying(FieldException.class, ex -> assertThat(String.valueOf(ex.getReason())).doesNotContain(CANARY));
        assertThatThrownBy(() -> write(Map.of("cf_secret", CANARY), writerRole()))
            .isInstanceOfSatisfying(FieldException.class, ex -> assertThat(String.valueOf(ex.getReason())).doesNotContain(CANARY));
        assertThat(store.values.get(objectId)).isEmpty();
    }

    /** Un champ à lecture restreinte n'apparaît que pour les rôles listés (et le super-administrateur). */
    @Test
    public void readIsFilteredByRole() {
        write(Map.of("cf_restricted", "réservé", "cf_text", "public"), ADMIN, RESTRICTED_READER);
        assertThat(read(writerRole())).containsEntry("cf_text", "public").doesNotContainKey("cf_restricted");
        assertThat(read(RESTRICTED_READER, writerRole())).containsEntry("cf_restricted", "réservé");
        assertThat(read(SUPER)).containsEntry("cf_restricted", "réservé");
    }

    /** Un utilisateur qui ne voit pas un champ ne l'efface pas en modifiant l'objet. */
    @Test
    public void valuesAreKeptWhenAnotherRoleUpdates() {
        write(Map.of("cf_restricted", "gardé", "cf_secret", "gardé-aussi"), ADMIN, RESTRICTED_READER);
        write(Map.of("cf_text", "modifié"), writerRole());
        assertThat(store.values.get(objectId)).containsEntry("cf_restricted", "gardé")
            .containsEntry("cf_secret", "gardé-aussi").containsEntry("cf_text", "modifié");

        write(Map.of("cf_flag", true), writerRole());
        assertThat(store.values.get(objectId)).containsEntry("cf_text", "modifié").containsEntry("cf_flag", true);
        Map<String, Object> removal = new HashMap<>();
        removal.put("cf_text", null);
        write(removal, writerRole());
        assertThat(store.values.get(objectId)).doesNotContainKey("cf_text").containsEntry("cf_flag", true)
            .containsEntry("cf_restricted", "gardé");
    }

    /** Un champ {@code sensitive} sans rôle explicite est masqué (lecture, écriture, recherche, export) hors administrateurs. */
    @Test
    public void sensitiveFieldIsMasked() {
        write(Map.of("cf_secret", CANARY), ADMIN);
        assertThat(read(writerRole())).doesNotContainKey("cf_secret");
        assertThat(read(ADMIN)).containsEntry("cf_secret", CANARY);
        assertThat(read(SUPER)).containsEntry("cf_secret", CANARY);

        as(writerRole());
        assertThat(service.valuesFor(objectType(), List.of(objectId)).get(objectId)).doesNotContainKey("cf_secret");
        assertThatThrownBy(() -> service.search(objectType(), "cf_secret", CANARY, 0, 10))
            .isInstanceOfSatisfying(FieldException.class, ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
        as(ADMIN);
        assertThat(service.search(objectType(), "cf_secret", CANARY, 0, 10).ids()).containsExactly(objectId);
    }

    /** Champs imprimables d'un objet : formatés, sans champ sensible, non imprimable ni illisible pour le rôle courant. */
    @Test
    public void printableFieldsAreFormattedAndNeverSensitive() {
        definitions.create(TENANT, new FieldDefinition(null, null, objectType(), "cf_p_flag", "Urgent", null,
            FieldType.BOOLEAN, false, List.of(), FieldRules.NONE, 20, false, true, Set.of(), Set.of(), false, true, 1, null));
        definitions.create(TENANT, new FieldDefinition(null, null, objectType(), "cf_p_multi", "Options", null,
            FieldType.MULTI_SELECT, false, List.of("x", "y"), FieldRules.NONE, 21, false, true, Set.of(), Set.of(), false, true, 1, null));
        definitions.create(TENANT, new FieldDefinition(null, null, objectType(), "cf_p_restricted", "Réservé", null,
            FieldType.TEXT, false, List.of(), FieldRules.NONE, 22, false, true, Set.of(RESTRICTED_READER), Set.of(), false, true, 1, null));
        assertThatThrownBy(() -> definitions.create(TENANT, new FieldDefinition(null, null, objectType(), "cf_p_secret", "Secret",
            null, FieldType.TEXT, false, List.of(), FieldRules.NONE, 23, false, true, Set.of(), Set.of(), true, true, 1, null)))
            .isInstanceOfSatisfying(FieldException.class, ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));

        write(Map.of("cf_text", "non imprimable", "cf_secret", CANARY, "cf_p_flag", true, "cf_p_multi", List.of("x", "y"),
            "cf_p_restricted", "réservé"), ADMIN);
        as(writerRole());
        assertThat(service.printableFields(objectType(), objectId)).containsExactly(
            new be.clinitrak.fields.PrintableField("Urgent", "Oui"),
            new be.clinitrak.fields.PrintableField("Options", "x, y"));
        as(ADMIN, RESTRICTED_READER);
        assertThat(service.printableFields(objectType(), objectId)).extracting(be.clinitrak.fields.PrintableField::label)
            .containsExactly("Urgent", "Options", "Réservé");
        tenant = "tenant-b";
        assertThatThrownBy(() -> service.printableFields(objectType(), objectId))
            .isInstanceOfSatisfying(FieldException.class, ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    /**
     * Migrations : la bibliothèque livre le changelog de {@code field_definitions} (avec la colonne {@code printable}) et le master
     * Liquibase du service l'inclut (ou, à défaut, crée lui-même la table).
     */
    @Test
    public void hostChangelogReferencesTheLibraryChangelog() throws IOException {
        String library = new ClassPathResource(LIBRARY_CHANGELOG).getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(library).contains("CREATE TABLE IF NOT EXISTS field_definitions").contains("printable BOOLEAN NOT NULL DEFAULT FALSE")
            .contains("--changeset");
        String master = new ClassPathResource(masterChangelogLocation()).getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(master.contains("classpath:" + LIBRARY_CHANGELOG)
            || (master.contains("field_definitions") && master.contains("printable")))
            .as("%s doit inclure classpath:%s", masterChangelogLocation(), LIBRARY_CHANGELOG).isTrue();
    }

    /** Recherche et export : seuls les champs lisibles, uniquement pour les objets du tenant. */
    @Test
    public void searchAndExportReturnOnlyReadableValues() {
        write(Map.of("cf_text", "recherche", "cf_restricted", "réservé"), ADMIN, RESTRICTED_READER);
        as(writerRole());
        assertThat(service.search(objectType(), "cf_text", "recherche", 0, 10).ids()).containsExactly(objectId);
        assertThat(service.valuesFor(objectType(), List.of(objectId, UUID.randomUUID())))
            .containsOnlyKeys(objectId);
        assertThat(service.valuesFor(objectType(), List.of(objectId)).get(objectId))
            .containsEntry("cf_text", "recherche").doesNotContainKey("cf_restricted");
        assertThatThrownBy(() -> service.search(objectType(), "cf_restricted", "réservé", 0, 10)).isInstanceOf(FieldException.class);
    }

    /** Un rôle sans droit d'écriture sur l'objet reçoit 403 et rien n'est modifié. */
    @Test
    public void roleWithoutWriteRightIsForbidden() {
        assertThatThrownBy(() -> write(Map.of("cf_text", "x"), OUTSIDER))
            .isInstanceOfSatisfying(FieldException.class, ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        assertThat(store.values.get(objectId)).isEmpty();
    }

    /** La garde d'état déclarée dans {@code application.yml} refuse l'écriture quand l'objet est verrouillé. */
    @Test
    public void stateGuardBlocksWritesWhenLocked() {
        if (guardColumn() == null) {
            assertThat(lockedGuardValue()).as("pas de garde dans application.yml : lockedGuardValue() doit être null").isNull();
            return;
        }
        assertThat(lockedGuardValue()).as("une garde est déclarée (%s) : lockedGuardValue() doit fournir un état verrouillé",
            properties.writeGuards().get(objectType())).isNotNull();
        write(Map.of("cf_text", "avant"), writerRole());
        store.guard.put(objectId, lockedGuardValue());
        assertThatThrownBy(() -> write(Map.of("cf_text", "après"), writerRole()))
            .isInstanceOfSatisfying(FieldException.class, ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
        assertThat(store.values.get(objectId)).containsEntry("cf_text", "avant");
        assertThat(read(writerRole())).containsEntry("cf_text", "avant");
    }

    /** Écriture : le verrou de version est incrémenté (une sauvegarde JPA obsolète échouera) ; une écriture refusée ne l'incrémente pas. */
    @Test
    public void successfulWriteBumpsVersionAndRefusedWriteDoesNot() {
        int before = store.versions.get(objectId);
        write(Map.of("cf_text", "v1"), writerRole());
        assertThat(store.versions.get(objectId)).isEqualTo(before + 1);
        assertThatThrownBy(() -> write(Map.of("cf_number", CANARY), writerRole())).isInstanceOf(FieldException.class);
        assertThat(store.versions.get(objectId)).isEqualTo(before + 1);
    }

    /** Un autre tenant ne voit ni les valeurs, ni l'objet, ni les définitions du premier ; un objet supprimé est introuvable. */
    @Test
    public void tenantsAreIsolatedAndDeletedObjectsAreNotFound() {
        write(Map.of("cf_text", "a-seulement"), ADMIN);
        tenant = "tenant-b";
        assertThatThrownBy(() -> read(ADMIN)).isInstanceOfSatisfying(FieldException.class,
            ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
        assertThatThrownBy(() -> write(Map.of("cf_text", "x"), ADMIN)).isInstanceOf(FieldException.class);
        assertThat(definitions.list("tenant-b", objectType())).extracting(FieldDefinition::fieldKey).doesNotContain("cf_text");
        assertThat(service.valuesFor(objectType(), List.of(objectId))).isEmpty();
        tenant = TENANT;
        assertThat(read(ADMIN)).containsEntry("cf_text", "a-seulement");
        store.deleted.add(objectId);
        assertThatThrownBy(() -> read(ADMIN)).isInstanceOf(FieldException.class);
        assertThat(service.valuesFor(objectType(), List.of(objectId))).isEmpty();
    }

    /** Un type d'objet non déclaré est inconnu (404). */
    @Test
    public void undeclaredObjectTypeIsUnknown() {
        as(ADMIN);
        assertThatThrownBy(() -> service.read("NOT_A_DECLARED_TYPE", objectId)).isInstanceOfSatisfying(FieldException.class,
            ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    /** Limites : nombre de clés par écriture, longueur du texte, nombre de champs actifs, taille des définitions. */
    @Test
    public void sizeLimitsAreEnforced() {
        Map<String, Object> many = new LinkedHashMap<>();
        for (int i = 0; i <= FieldValidator.MAX_SUBMITTED_KEYS; i++) {
            many.put("k" + i, "v");
        }
        assertThatThrownBy(() -> write(many, ADMIN)).isInstanceOfSatisfying(FieldException.class,
            ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));

        FieldDefinition huge = field("cf_huge", FieldType.LONG_TEXT, List.of(), new FieldRules(null, Integer.MAX_VALUE, null, null, null),
            Set.of(), Set.of(), false);
        assertThatThrownBy(() -> definitions.create(TENANT, huge)).isInstanceOf(FieldException.class);

        // une définition insérée directement (hors règles) ne permet pas de dépasser le plafond absolu du texte
        repo.insert(new FieldDefinition(null, TENANT, objectType(), "cf_unbounded", "x", null, FieldType.LONG_TEXT, false,
            List.of(), new FieldRules(null, Integer.MAX_VALUE, null, null, null), 1, false, true, Set.of(), Set.of(), false, 1, null));
        assertThatThrownBy(() -> write(Map.of("cf_unbounded", "x".repeat(FieldValidator.MAX_TEXT_LENGTH + 1)), ADMIN))
            .isInstanceOf(FieldException.class);
        assertThat(store.values.get(objectId)).isEmpty();

        List<String> tooManyValues = new ArrayList<>();
        for (int i = 0; i <= FieldValidator.MAX_MULTI_VALUES; i++) {
            tooManyValues.add("x");
        }
        assertThatThrownBy(() -> write(Map.of("cf_multi", tooManyValues), ADMIN)).isInstanceOf(FieldException.class);

        assertThatThrownBy(() -> definitions.create(TENANT, new FieldDefinition(null, null, objectType(), "cf_longlabel",
            "L".repeat(FieldDefinitionService.MAX_LABEL_LENGTH + 1), null, FieldType.TEXT, false, List.of(), FieldRules.NONE, 1,
            false, true, Set.of(), Set.of(), false, 1, null))).isInstanceOf(FieldException.class);

        int existing = (int) repo.findAll(TENANT, objectType()).stream().filter(d -> !d.systemField() && d.active()).count();
        for (int i = existing; i < FieldDefinitionService.MAX_ACTIVE_FIELDS; i++) {
            definitions.create(TENANT, field("fill_" + i, FieldType.TEXT, List.of(), FieldRules.NONE, Set.of(), Set.of(), false));
        }
        assertThatThrownBy(() -> definitions.create(TENANT, field("one_too_many", FieldType.TEXT, List.of(), FieldRules.NONE,
            Set.of(), Set.of(), false))).isInstanceOfSatisfying(FieldException.class,
            ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
    }
}
