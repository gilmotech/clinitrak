package be.clinitrak.auth.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.Set;

/**
 * Création d'un tenant (établissement) avec ses modules initiaux.
 *
 * @param slug         identifiant court unique (minuscules, chiffres, tirets ; 3 à 63 caractères)
 * @param name         nom complet de l'établissement
 * @param domain       domaine personnalisé (facultatif)
 * @param contactEmail email de contact (facultatif)
 * @param moduleCodes  modules à activer dès la création (parents avant enfants gérés automatiquement) ; vide = aucun
 */
@Schema(description = "Création d'un tenant")
public record TenantCreateRequest(
    @NotBlank @Size(min = 3, max = 63)
    @Pattern(regexp = "^[a-z0-9][a-z0-9\\-]{1,61}[a-z0-9]$",
        message = "Slug invalide : minuscules, chiffres et tirets, 3 à 63 caractères")
    String slug,
    @NotBlank @Size(max = 255) String name,
    @Size(max = 255) String domain,
    @Size(max = 255) String contactEmail,
    Set<String> moduleCodes
) {
}
