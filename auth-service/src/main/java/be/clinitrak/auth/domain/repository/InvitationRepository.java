package be.clinitrak.auth.domain.repository;

import be.clinitrak.auth.domain.entity.Invitation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Repository des invitations. */
@Repository
public interface InvitationRepository extends JpaRepository<Invitation, UUID> {

    /**
     * @param tokenHash SHA-256 du jeton
     * @return l'invitation correspondante
     */
    Optional<Invitation> findByTokenHash(String tokenHash);

    /**
     * Invitations non acceptées ni révoquées d'un email dans un tenant (à révoquer lors d'une ré-invitation).
     *
     * @param tenantId tenant
     * @param email    email (insensible à la casse)
     * @return invitations en cours
     */
    @Query("SELECT i FROM Invitation i WHERE i.tenantId = :tenantId AND LOWER(i.email) = LOWER(:email) "
        + "AND i.acceptedAt IS NULL AND i.revokedAt IS NULL AND i.deleted = false")
    List<Invitation> findOpen(@Param("tenantId") UUID tenantId, @Param("email") String email);
}
