package be.clinitrak.exchange.domain.repository;

import be.clinitrak.exchange.domain.entity.ExchangeMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Repository Spring Data JPA pour les messages de demandes d'échange.
 */
@Repository
public interface ExchangeMessageRepository extends JpaRepository<ExchangeMessage, UUID> {

    /**
     * Retourne tous les messages d'une demande pour un tenant, triés par date d'envoi.
     *
     * @param requestId UUID de la demande d'échange
     * @param tenantIds identifiants acceptés du tenant (UUID canonique, puis ancien slug)
     * @return liste de messages triés par {@code sentAt} croissant
     */
    List<ExchangeMessage> findByRequest_IdAndTenantIdInAndDeletedFalseOrderBySentAtAsc(UUID requestId, Collection<String> tenantIds);

    /**
     * Rattache au tenant canonique les messages encore stockés sous un ancien identifiant (slug). Idempotent.
     *
     * @param canonicalId UUID du tenant
     * @param legacyIds   anciens identifiants (slug) de ce même tenant
     * @return nombre de lignes modifiées
     */
    @Modifying
    @Query("update ExchangeMessage m set m.tenantId = :canonicalId where m.tenantId in :legacyIds")
    int reattachTenant(@Param("canonicalId") String canonicalId, @Param("legacyIds") Collection<String> legacyIds);
}
