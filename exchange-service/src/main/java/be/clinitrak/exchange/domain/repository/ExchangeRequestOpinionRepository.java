package be.clinitrak.exchange.domain.repository;

import be.clinitrak.exchange.domain.entity.ExchangeRequestOpinion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Avis officiels des demandes d'échange. */
@Repository
public interface ExchangeRequestOpinionRepository extends JpaRepository<ExchangeRequestOpinion, UUID> {

    /**
     * @param requestId demande
     * @param tenantIds identifiants acceptés du tenant
     * @return avis dans l'ordre chronologique
     */
    List<ExchangeRequestOpinion> findByRequest_IdAndTenantIdInAndDeletedFalseOrderByCreatedAtAsc(UUID requestId, Collection<String> tenantIds);

    /**
     * @param requestId demande
     * @return nombre d'avis
     */
    long countByRequest_IdAndDeletedFalse(UUID requestId);

    /**
     * @param requestId demande
     * @return avis le plus récent
     */
    Optional<ExchangeRequestOpinion> findFirstByRequest_IdAndDeletedFalseOrderByCreatedAtDesc(UUID requestId);
}
