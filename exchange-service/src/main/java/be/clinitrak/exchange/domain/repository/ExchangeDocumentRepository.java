package be.clinitrak.exchange.domain.repository;

import be.clinitrak.exchange.domain.entity.ExchangeDocument;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Repository Spring Data JPA pour les documents attachés aux demandes d'échange.
 */
@Repository
public interface ExchangeDocumentRepository extends JpaRepository<ExchangeDocument, UUID> {

    /**
     * Retourne tous les documents d'une demande d'échange.
     *
     * @param requestId UUID de la demande d'échange
     * @return liste des documents
     */
    List<ExchangeDocument> findByRequest_IdAndDeletedFalse(UUID requestId);

    /**
     * Rattache au tenant canonique les documents encore stockés sous un ancien identifiant (slug). Idempotent.
     *
     * @param canonicalId UUID du tenant
     * @param legacyIds   anciens identifiants (slug) de ce même tenant
     * @return nombre de lignes modifiées
     */
    @Modifying
    @Query("update ExchangeDocument d set d.tenantId = :canonicalId where d.tenantId in :legacyIds")
    int reattachTenant(@Param("canonicalId") String canonicalId, @Param("legacyIds") Collection<String> legacyIds);
}
