package be.clinitrak.auth.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.time.LocalDate;
import java.util.Map;

/**
 * Droit d'un tenant sur un module.
 *
 * @param moduleCode code du module
 * @param moduleName nom d'affichage du module
 * @param active     interrupteur manuel (false si jamais souscrit)
 * @param effective  true si le module est utilisable aujourd'hui (actif, dans les dates, module en vente)
 * @param startDate  début de validité (null si jamais souscrit)
 * @param endDate    fin de validité incluse (null = sans échéance)
 * @param options    options JSON de l'abonnement
 */
@Schema(description = "Droit d'un tenant sur un module")
public record TenantModuleResponse(
    String moduleCode,
    String moduleName,
    boolean active,
    boolean effective,
    LocalDate startDate,
    LocalDate endDate,
    Map<String, Object> options
) {
}
