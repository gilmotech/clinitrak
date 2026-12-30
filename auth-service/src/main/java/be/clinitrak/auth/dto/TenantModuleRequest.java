package be.clinitrak.auth.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.util.Map;

/**
 * Remplacement complet du droit d'un tenant sur un module (PUT).
 *
 * @param active    activer ou désactiver
 * @param startDate début de validité ; absent = aujourd'hui
 * @param endDate   fin de validité incluse ; absent = sans échéance
 * @param options   options JSON ; absent = aucune
 */
@Schema(description = "Activation / désactivation d'un module pour un tenant (remplacement complet)")
public record TenantModuleRequest(
    @NotNull(message = "active est obligatoire") Boolean active,
    LocalDate startDate,
    LocalDate endDate,
    Map<String, Object> options
) {
}
