package be.clinitrak.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Acceptation d'une invitation.
 *
 * @param token    jeton reçu par email
 * @param password mot de passe choisi (8 à 128 caractères)
 */
public record InvitationAcceptRequest(
    @NotBlank String token,
    @NotBlank @Size(min = 8, max = 128, message = "Le mot de passe doit contenir entre 8 et 128 caractères") String password
) {
}
