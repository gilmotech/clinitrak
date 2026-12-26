package be.clinitrak.fields;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.util.Map;

/**
 * Branchement « sans code » d'un objet : il suffit de déclarer sa table (et la colonne JSONB {@code custom_fields} dans la
 * migration) pour lire et écrire ses champs configurables par l'API générique {@code custom-values}.
 *
 * <pre>
 * clinitrak:
 *   fields:
 *     values-path: /api/v1/billing/custom-values
 *     tables:       { INVOICE: invoices }
 *     write-roles:  { INVOICE: "ROLE_CTC_COFI,ROLE_CTC_PM" }   # en plus d'ADMIN_TENANT et SUPER_ADMIN
 *     write-guards: { INVOICE: "status=DRAFT" }                # modifiable seulement si colonne = valeur(s)
 * </pre>
 *
 * @param tables      type d'objet → nom de la table (identifiant simple, vérifié au démarrage)
 * @param writeRoles  type d'objet → rôles autorisés à écrire (liste séparée par des virgules) ; absent = administrateurs seulement
 * @param writeGuards type d'objet → {@code colonne=VALEUR1|VALEUR2} : l'écriture n'est permise que si la colonne a l'une de ces valeurs
 */
@ConfigurationProperties(prefix = "clinitrak.fields")
public record CustomValuesProperties(
    @DefaultValue Map<String, String> tables,
    @DefaultValue Map<String, String> writeRoles,
    @DefaultValue Map<String, String> writeGuards
) {
}
