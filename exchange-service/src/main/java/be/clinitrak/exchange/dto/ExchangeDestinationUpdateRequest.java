package be.clinitrak.exchange.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Modification d'une destination (le code ne change jamais).
 *
 * @param label          libellé affiché au portail
 * @param description    description facultative
 * @param recipientRoles rôles internes destinataires
 * @param sortOrder      ordre d'affichage
 * @param active         proposée au portail (la destination CTC ne peut pas être désactivée)
 */
public record ExchangeDestinationUpdateRequest(
    @NotBlank @Size(max = 120) String label,
    @Size(max = 500) String description,
    @NotEmpty List<@NotBlank String> recipientRoles,
    @NotNull Integer sortOrder,
    @NotNull Boolean active
) {
}
