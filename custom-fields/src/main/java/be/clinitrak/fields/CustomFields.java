package be.clinitrak.fields;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Façade utilisée par les services métier : fusionne/valide les valeurs écrites et filtre celles qu'on peut lire,
 * avec les rôles de l'utilisateur authentifié et le tenant courant.
 */
public class CustomFields {

    private final FieldDefinitionService definitions;
    private final FieldTenantResolver tenantResolver;

    /**
     * @param definitions    gestion des définitions
     * @param tenantResolver tenant courant (fourni par le service)
     */
    public CustomFields(FieldDefinitionService definitions, FieldTenantResolver tenantResolver) {
        this.definitions = definitions;
        this.tenantResolver = tenantResolver;
    }

    /**
     * Valide les valeurs soumises et les fusionne aux valeurs existantes (à stocker dans {@code custom_fields}).
     *
     * @param objectType type d'objet
     * @param existing   valeurs actuelles (null à la création)
     * @param submitted  valeurs soumises (null = pas de changement)
     * @return valeurs à enregistrer
     * @throws FieldException 400 si invalide
     */
    public Map<String, Object> write(String objectType, Map<String, Object> existing, Map<String, Object> submitted) {
        return FieldValidator.apply(definitions.list(tenantResolver.tenantId(), objectType), existing, submitted, roles());
    }

    /**
     * Valeurs lisibles par l'utilisateur courant (champs actifs, rôle de lecture accordé).
     *
     * @param objectType type d'objet
     * @param stored     valeurs stockées
     * @return valeurs à exposer dans l'API
     */
    public Map<String, Object> read(String objectType, Map<String, Object> stored) {
        if (stored == null || stored.isEmpty()) {
            return Map.of();
        }
        return FieldValidator.readable(definitions.list(tenantResolver.tenantId(), objectType), stored, roles());
    }

    /**
     * Champs imprimables d'un objet (PDF, e-mails), avec leurs valeurs formatées, pour l'utilisateur courant.
     *
     * @param objectType type d'objet
     * @param stored     valeurs stockées de l'objet
     * @return champs actifs, imprimables, non sensibles et lisibles, dans l'ordre d'affichage
     * @see PrintableField#select
     */
    public List<PrintableField> printable(String objectType, Map<String, Object> stored) {
        if (stored == null || stored.isEmpty()) {
            return List.of();
        }
        return PrintableField.select(definitions.list(tenantResolver.tenantId(), objectType), stored, roles());
    }

    /** @return les définitions de l'objet pour le tenant courant */
    public List<FieldDefinition> definitions(String objectType) {
        return definitions.list(tenantResolver.tenantId(), objectType);
    }

    /**
     * Définition active d'un champ non système, si l'utilisateur courant peut le lire.
     *
     * @param objectType type d'objet
     * @param fieldKey   clé du champ
     * @return la définition, ou vide (inconnu, inactif, système ou illisible)
     */
    public java.util.Optional<FieldDefinition> readableField(String objectType, String fieldKey) {
        Set<String> roles = roles();
        return definitions(objectType).stream()
            .filter(d -> !d.systemField() && d.active() && d.fieldKey().equals(fieldKey) && FieldValidator.canRead(d, roles))
            .findFirst();
    }

    private static Set<String> roles() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? Set.of()
            : auth.getAuthorities().stream().map(GrantedAuthority::getAuthority).collect(Collectors.toSet());
    }
}
