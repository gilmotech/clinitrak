package be.clinitrak.exchange.domain.repository;

import be.clinitrak.exchange.domain.entity.ExchangeRequest;
import be.clinitrak.exchange.domain.enums.ExchangeStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Repository Spring Data JPA pour les demandes d'échange.
 */
@Repository
public interface ExchangeRequestRepository extends JpaRepository<ExchangeRequest, UUID> {

    /**
     * Retourne toutes les demandes d'un utilisateur externe pour un tenant donné.
     *
     * @param externalUserId UUID de l'utilisateur externe
     * @param tenantIds      identifiants acceptés du tenant (UUID canonique, puis ancien slug)
     * @return liste des demandes
     */
    List<ExchangeRequest> findByExternalUser_IdAndTenantIdInAndDeletedFalse(UUID externalUserId, Collection<String> tenantIds);

    /**
     * Retourne toutes les demandes d'un tenant donné (vue interne).
     *
     * @param tenantIds identifiants acceptés du tenant (UUID canonique, puis ancien slug)
     * @return liste de toutes les demandes du tenant
     */
    List<ExchangeRequest> findByTenantIdInAndDeletedFalse(Collection<String> tenantIds);

    /**
     * Recherche une demande par ID en vérifiant l'appartenance au tenant.
     *
     * @param id       UUID de la demande
     * @param tenantIds identifiants acceptés du tenant (UUID canonique, puis ancien slug)
     * @return demande ou empty
     */
    Optional<ExchangeRequest> findByIdAndTenantIdInAndDeletedFalse(UUID id, Collection<String> tenantIds);

    /**
     * Retourne les demandes par statut pour un tenant.
     *
     * @param status   statut à filtrer
     * @param tenantIds identifiants acceptés du tenant (UUID canonique, puis ancien slug)
     * @return liste des demandes au statut donné
     */
    List<ExchangeRequest> findByStatusAndTenantIdInAndDeletedFalse(ExchangeStatus status, Collection<String> tenantIds);

    /**
     * Rattache au tenant canonique les demandes encore stockées sous un ancien identifiant (slug), supprimées
     * logiquement comprises. Idempotent : une seconde exécution ne trouve plus rien.
     *
     * @param canonicalId UUID du tenant
     * @param legacyIds   anciens identifiants (slug) de ce même tenant
     * @return nombre de lignes modifiées
     */
    @Modifying
    @Query("update ExchangeRequest r set r.tenantId = :canonicalId where r.tenantId in :legacyIds")
    int reattachTenant(@Param("canonicalId") String canonicalId, @Param("legacyIds") Collection<String> legacyIds);
}
