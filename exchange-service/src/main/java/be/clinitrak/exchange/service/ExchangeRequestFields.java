package be.clinitrak.exchange.service;

import be.clinitrak.exchange.domain.enums.ExternalUserRole;
import be.clinitrak.exchange.module.TenantModuleDirectory;
import be.clinitrak.fields.CustomFields;
import be.clinitrak.fields.FieldDefinition;
import be.clinitrak.fields.FieldDefinitionService;
import be.clinitrak.fields.FieldRules;
import be.clinitrak.fields.FieldType;
import be.clinitrak.fields.FieldValidator;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Champs configurables des demandes d'échange ({@value #OBJECT_TYPE}) : point unique d'accès pour les deux publics.
 *
 * <p><b>Interne</b> (JWT interne) : {@link #readInternal} délègue à {@link CustomFields} (filtrage par les rôles de
 * l'utilisateur, tenant du jeton) ; l'écriture interne passe par l'API générique {@code custom-values}.
 *
 * <p><b>Externe</b> (JWT externe, ADR-002) : les règles de la bibliothèque (« liste de rôles vide = tous ») ne sont
 * <b>pas</b> applicables à un externe. Ici, un champ n'est visible (ou saisissable) par un externe que si
 * <ul>
 *   <li>il est actif, non système et <b>non sensible</b> (un champ sensible n'est jamais exposé à un externe) ;</li>
 *   <li>ET la liste {@code readRoles} (resp. {@code writeRoles}) contient <b>explicitement</b> son rôle externe
 *       ({@code ROLE_EXTERNAL_COMPANY}, {@code ROLE_EXTERNAL_INVESTIGATOR} ou {@code ROLE_EXTERNAL_CE_REQUESTOR}).</li>
 * </ul>
 * Une liste vide signifie donc « aucun externe ». Le {@code ROLE_SUPER_ADMIN} et les rôles internes ne sont jamais
 * pris en compte (seuls les rôles {@code ROLE_EXTERNAL_*} de l'appelant sont retenus). Les définitions sont lues sous
 * l'identifiant canonique (UUID) du tenant, car c'est la clé sous laquelle un administrateur les crée alors qu'un
 * externe désigne son tenant par son slug. Les valeurs des champs que l'externe ne peut pas écrire restent intactes.
 */
@Component
public class ExchangeRequestFields {

    /** Type d'objet des demandes d'échange dans {@code field_definitions}. */
    public static final String OBJECT_TYPE = "EXCHANGE_REQUEST";

    /** Préfixe des autorités d'un utilisateur externe (voir {@code ExchangeJwtFilter}). */
    public static final String EXTERNAL_ROLE_PREFIX = "ROLE_EXTERNAL_";

    private static final Set<String> EXTERNAL_ROLES = java.util.Arrays.stream(ExternalUserRole.values())
        .map(r -> EXTERNAL_ROLE_PREFIX + r.name()).collect(Collectors.toUnmodifiableSet());

    /**
     * Définition d'un champ telle que vue par un externe : aucune liste de rôles ni indicateur interne.
     *
     * @param fieldKey     clé du champ (à utiliser dans {@code customFields})
     * @param label        libellé
     * @param helpText     aide
     * @param type         type de donnée
     * @param required     obligatoire (seulement si le champ est saisissable par cet externe)
     * @param choices      choix (SELECT / MULTI_SELECT)
     * @param rules        contraintes de validation
     * @param displayOrder ordre d'affichage
     * @param writable     vrai si l'externe peut saisir ce champ (sinon lecture seule)
     */
    public record ExternalFieldDefinition(String fieldKey, String label, String helpText, FieldType type, boolean required,
                                          List<String> choices, FieldRules rules, int displayOrder, boolean writable) {
    }

    private final FieldDefinitionService definitions;
    private final CustomFields customFields;
    private final TenantModuleDirectory directory;

    /**
     * @param definitions  définitions de champs (tenant explicite)
     * @param customFields façade (tenant et rôles de la requête interne en cours)
     * @param directory    annuaire des tenants (slug → UUID)
     */
    public ExchangeRequestFields(FieldDefinitionService definitions, CustomFields customFields,
                                 TenantModuleDirectory directory) {
        this.definitions = definitions;
        this.customFields = customFields;
        this.directory = directory;
    }

    /**
     * Rôles externes ({@code ROLE_EXTERNAL_*} connus) de l'utilisateur authentifié. Tout autre rôle est ignoré.
     *
     * @return rôles externes, vide si l'appelant n'est pas un externe
     */
    public Set<String> externalRoles() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) {
            return Set.of();
        }
        return auth.getAuthorities().stream().map(GrantedAuthority::getAuthority)
            .filter(EXTERNAL_ROLES::contains).collect(Collectors.toUnmodifiableSet());
    }

    /**
     * Valeurs visibles par l'utilisateur <b>interne</b> courant (rôles de lecture de chaque champ, tenant du jeton).
     *
     * @param stored valeurs stockées
     * @return valeurs lisibles
     */
    public Map<String, Object> readInternal(Map<String, Object> stored) {
        return customFields.read(OBJECT_TYPE, stored);
    }

    /**
     * Valeurs visibles par un externe : champs dont {@code readRoles} contient explicitement un de ses rôles.
     *
     * @param stored    valeurs stockées
     * @param tenantKey tenant de la demande (slug ou UUID)
     * @param roles     rôles externes de l'appelant
     * @return valeurs lisibles, jamais null
     */
    public Map<String, Object> readExternal(Map<String, Object> stored, String tenantKey, Set<String> roles) {
        if (stored == null || stored.isEmpty()) {
            return Map.of();
        }
        List<FieldDefinition> readable = visible(tenantKey, roles, false);
        return FieldValidator.readable(readable, stored, roles);
    }

    /**
     * Valide et fusionne les valeurs soumises par un externe. Seuls les champs dont {@code writeRoles} contient
     * explicitement un de ses rôles sont connus : tout autre (inexistant, interne, sensible, inactif) est refusé avec
     * le même message « champ inconnu », sans révéler son existence. Les valeurs existantes des autres champs sont
     * conservées ; les champs obligatoires saisissables par l'externe sont contrôlés.
     *
     * @param existing  valeurs actuelles (null à la création)
     * @param submitted valeurs soumises (null = aucun changement)
     * @param tenantKey tenant de la demande
     * @param roles     rôles externes de l'appelant
     * @return valeurs à enregistrer
     * @throws be.clinitrak.fields.FieldException 400 si invalide
     */
    public Map<String, Object> writeExternal(Map<String, Object> existing, Map<String, Object> submitted, String tenantKey,
                                             Set<String> roles) {
        return FieldValidator.apply(visible(tenantKey, roles, true), existing, submitted, roles);
    }

    /**
     * Définitions affichables à un externe (lisibles ou saisissables), triées par ordre d'affichage.
     *
     * @param tenantKey tenant de la demande
     * @param roles     rôles externes de l'appelant
     * @return définitions sans liste de rôles
     */
    public List<ExternalFieldDefinition> definitionsForExternal(String tenantKey, Set<String> roles) {
        Map<String, FieldDefinition> writable = new LinkedHashMap<>();
        visible(tenantKey, roles, true).forEach(d -> writable.put(d.fieldKey(), d));
        Map<String, FieldDefinition> all = new LinkedHashMap<>();
        visible(tenantKey, roles, false).forEach(d -> all.put(d.fieldKey(), d));
        all.putAll(writable);
        return all.values().stream()
            .sorted(java.util.Comparator.comparingInt(FieldDefinition::displayOrder).thenComparing(FieldDefinition::fieldKey))
            .map(d -> new ExternalFieldDefinition(d.fieldKey(), d.label(), d.helpText(), d.type(),
                d.required() && writable.containsKey(d.fieldKey()), d.choices(), d.rules(), d.displayOrder(),
                writable.containsKey(d.fieldKey())))
            .toList();
    }

    /** Définitions actives, non système, non sensibles, dont la liste de rôles contient explicitement un rôle de l'externe. */
    private List<FieldDefinition> visible(String tenantKey, Set<String> roles, boolean write) {
        Set<String> external = roles == null ? Set.of()
            : roles.stream().filter(EXTERNAL_ROLES::contains).collect(Collectors.toUnmodifiableSet());
        if (external.isEmpty()) {
            return List.of();
        }
        String tenant = directory.canonicalIdOf(tenantKey).orElse(null);
        if (tenant == null) {
            return List.of();
        }
        return definitions.list(tenant, OBJECT_TYPE).stream()
            .filter(d -> d.active() && !d.systemField() && !d.sensitive())
            .filter(d -> {
                Set<String> allowed = write ? d.writeRoles() : d.readRoles();
                return allowed != null && external.stream().anyMatch(allowed::contains);
            })
            .toList();
    }
}
