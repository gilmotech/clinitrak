package be.clinitrak.exchange.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Création d'une destination d'échange.
 *
 * @param code           code stable en majuscules (lettres, chiffres, {@code _}), unique dans le tenant
 * @param label          libellé affiché au portail
 * @param description    description facultative
 * @param recipientRoles rôles internes destinataires (système, jamais SUPER_ADMIN)
 * @param sortOrder      ordre d'affichage (0 par défaut)
 * @param active         active dès la création (vrai par défaut)
 */
public record ExchangeDestinationCreateRequest(
    @NotBlank @Pattern(regexp = "^[A-Z][A-Z0-9_]{1,49}$", message = "code : majuscules, chiffres et _ (2 à 50 caractères)") String code,
    @NotBlank @Size(max = 120) String label,
    @Size(max = 500) String description,
    @NotEmpty List<@NotBlank String> recipientRoles,
    Integer sortOrder,
    Boolean active
) {
}
