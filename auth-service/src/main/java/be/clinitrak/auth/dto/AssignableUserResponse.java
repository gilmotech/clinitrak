package be.clinitrak.auth.dto;

import java.util.UUID;

/**
 * Utilisateur proposé dans un sélecteur « Attribuer à… ». Volontairement minimal : ni adresse e-mail, ni hash, ni état
 * de verrouillage.
 *
 * @param id          identifiant de l'utilisateur
 * @param displayName prénom et nom
 * @param role        rôle système retenu pour l'affichage (avec le préfixe, ex. {@code ROLE_CE_SECRETARY}) : le rôle du filtre
 *                    {@code ?role=} s'il est fourni, sinon le premier rôle par ordre alphabétique
 */
public record AssignableUserResponse(UUID id, String displayName, String role) {
}
