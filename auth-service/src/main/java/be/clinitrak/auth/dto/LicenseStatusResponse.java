package be.clinitrak.auth.dto;

import java.time.LocalDate;
import java.util.List;

/**
 * État de la licence installée.
 *
 * @param mode               mode de déploiement (SAAS / ON_PREMISE)
 * @param state              MISSING, NOT_STARTED, ACTIVE, GRACE, READ_ONLY, EXPIRED
 * @param licenseId          identifiant de la licence (null si absente)
 * @param customer           client
 * @param tenantSlug         tenant rattaché
 * @param validUntil         fin de licence (avant grâce)
 * @param daysUntilExpiry    jours restants jusqu'à la fin de licence (négatif après)
 * @param lastEffectiveDay   dernier jour avant refus des modules (après grâce et lecture seule)
 * @param modules            codes couverts
 */
public record LicenseStatusResponse(
    String mode, String state, String licenseId, String customer, String tenantSlug,
    LocalDate validUntil, Long daysUntilExpiry, LocalDate lastEffectiveDay, List<String> modules
) {
}
