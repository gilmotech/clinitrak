package be.clinitrak.auth.license;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * Licence vérifiée (contenu de la charge utile du JWS).
 *
 * @param licenseId  identifiant unique de la licence
 * @param customer   nom du client
 * @param tenantSlug slug du tenant local rattaché
 * @param validFrom  premier jour de validité
 * @param validUntil dernier jour de validité (inclus), avant grâce et lecture seule
 * @param modules    modules couverts
 * @param limits     limites commerciales (informatives en v1 : non appliquées)
 */
public record License(
    String licenseId, String customer, String tenantSlug,
    LocalDate validFrom, LocalDate validUntil,
    List<Module> modules, Map<String, Object> limits
) {

    /**
     * Module couvert par la licence.
     *
     * @param code       code du catalogue
     * @param validUntil fin propre au module (dure sans grâce) ; null = fin de la licence (avec grâce)
     * @param options    options d'abonnement
     */
    public record Module(String code, LocalDate validUntil, Map<String, Object> options) {
    }
}
