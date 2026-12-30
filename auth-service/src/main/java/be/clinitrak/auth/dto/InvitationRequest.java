package be.clinitrak.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.Set;

/**
 * Invitation d'un utilisateur.
 *
 * @param email     adresse de l'invité
 * @param firstName prénom
 * @param lastName  nom
 * @param roles     rôles système accordés (ex. ROLE_PHARMACIST) ; ROLE_SUPER_ADMIN est refusé
 */
public record InvitationRequest(
    @NotBlank @Email @Size(max = 255) String email,
    @NotBlank @Size(max = 100) String firstName,
    @NotBlank @Size(max = 100) String lastName,
    @NotEmpty Set<@NotBlank String> roles
) {
}
