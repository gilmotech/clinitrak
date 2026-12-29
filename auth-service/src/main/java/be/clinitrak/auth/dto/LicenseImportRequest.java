package be.clinitrak.auth.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Import d'une licence.
 *
 * @param license contenu du fichier de licence (JWS compact)
 */
public record LicenseImportRequest(@NotBlank(message = "La licence est obligatoire") String license) {
}
