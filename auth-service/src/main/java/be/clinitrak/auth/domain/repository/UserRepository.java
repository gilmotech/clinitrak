package be.clinitrak.auth.domain.repository;

import be.clinitrak.auth.domain.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Repository JPA pour les utilisateurs.
 *
 * <p>Toutes les requêtes filtrent implicitement sur {@code deleted = false}.
 */
@Repository
public interface UserRepository extends JpaRepository<User, UUID> {

    /**
     * Recherche un utilisateur par email et tenant (login).
     *
     * @param email    adresse email (insensible à la casse)
     * @param tenantId identifiant du tenant
     * @return l'utilisateur s'il existe et n'est pas supprimé
     */
    @Query("SELECT u FROM User u WHERE LOWER(u.email) = LOWER(:email) AND u.tenantId = :tenantId AND u.deleted = false")
    Optional<User> findByEmailAndTenantId(@Param("email") String email, @Param("tenantId") UUID tenantId);

    /**
     * Vérifie l'unicité de l'email dans un tenant.
     *
     * @param email    adresse email
     * @param tenantId identifiant du tenant
     * @return true si l'email est déjà utilisé
     */
    boolean existsByEmailIgnoreCaseAndTenantId(String email, UUID tenantId);

    /**
     * Utilisateurs actifs d'un tenant ayant un rôle donné.
     *
     * @param tenantId identifiant du tenant
     * @param role     nom du rôle (ex. ROLE_PHARMACIST)
     * @return utilisateurs activés et non supprimés
     */
    @Query("SELECT DISTINCT u FROM User u JOIN u.roles r WHERE u.tenantId = :tenantId AND r.name = :role "
        + "AND u.enabled = true AND u.deleted = false")
    java.util.List<User> findActiveByTenantIdAndRole(@Param("tenantId") UUID tenantId, @Param("role") String role);

    /**
     * Indique si au moins un utilisateur non supprimé porte le rôle donné (tous tenants confondus).
     *
     * @param role nom du rôle (ex. ROLE_SUPER_ADMIN)
     * @return true si un tel utilisateur existe
     */
    @Query("SELECT COUNT(u) > 0 FROM User u JOIN u.roles r WHERE r.name = :role AND u.deleted = false")
    boolean existsByRoleName(@Param("role") String role);

    /**
     * Utilisateurs actifs d'un tenant, triés par nom puis prénom, éventuellement limités à un rôle.
     *
     * @param tenantId identifiant du tenant (jamais celui d'un autre établissement)
     * @param role     nom exact du rôle (ex. ROLE_CE_SECRETARY), ou {@code null} pour tous
     * @param pageable limite de résultats
     * @return utilisateurs activés et non supprimés du tenant
     */
    @Query("SELECT DISTINCT u FROM User u LEFT JOIN u.roles r WHERE u.tenantId = :tenantId AND u.enabled = true "
        + "AND u.deleted = false AND (:role IS NULL OR r.name = :role) ORDER BY u.lastName, u.firstName, u.id")
    java.util.List<User> findActiveByTenant(@Param("tenantId") UUID tenantId, @Param("role") String role,
                                            org.springframework.data.domain.Pageable pageable);
}
