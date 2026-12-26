package be.clinitrak.auth.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Invitation créée. Le lien (jeton) n'est jamais renvoyé : il part uniquement par email.
 *
 * @param id        identifiant de l'invitation
 * @param email     invité
 * @param roles     rôles accordés
 * @param expiresAt fin de validité
 * @param emailSent false si l'envoi a échoué (relancer l'invitation)
 */
public record InvitationResponse(UUID id, String email, List<String> roles, Instant expiresAt, boolean emailSent) {
}
