package be.clinitrak.auth.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/**
 * Invitation d'un futur utilisateur dans un tenant : lien à usage unique et durée limitée.
 * Seul le SHA-256 du jeton est conservé.
 */
@Entity
@Table(name = "invitations")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Invitation extends BaseEntity {

    /** Tenant d'accueil. */
    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    /** Email de l'invité (devient l'identifiant de connexion). */
    @Column(name = "email", nullable = false, length = 255)
    private String email;

    /** Prénom. */
    @Column(name = "first_name", nullable = false, length = 100)
    private String firstName;

    /** Nom. */
    @Column(name = "last_name", nullable = false, length = 100)
    private String lastName;

    /** Rôles accordés, séparés par des virgules. */
    @Column(name = "role_names", nullable = false, length = 500)
    private String roleNames;

    /** SHA-256 hexadécimal du jeton. */
    @Column(name = "token_hash", nullable = false, length = 64)
    private String tokenHash;

    /** Fin de validité. */
    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    /** Date d'acceptation (null tant que non acceptée). */
    @Column(name = "accepted_at")
    private Instant acceptedAt;

    /** Date de révocation (remplacée par une nouvelle invitation, ou annulée). */
    @Column(name = "revoked_at")
    private Instant revokedAt;

    /** Auteur de l'invitation. */
    @Column(name = "invited_by", length = 255)
    private String invitedBy;

    /**
     * @param now date de référence
     * @return true si l'invitation peut encore être acceptée
     */
    public boolean isPending(Instant now) {
        return acceptedAt == null && revokedAt == null && expiresAt.isAfter(now) && !isDeleted();
    }
}
