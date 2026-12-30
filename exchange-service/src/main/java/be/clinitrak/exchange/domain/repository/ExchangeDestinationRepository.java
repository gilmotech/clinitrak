package be.clinitrak.exchange.domain.repository;

import be.clinitrak.exchange.domain.entity.ExchangeDestination;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Accès aux destinations d'échange, toujours bornées par tenant. */
public interface ExchangeDestinationRepository extends JpaRepository<ExchangeDestination, UUID> {

    /** @return destinations du tenant, dans l'ordre d'affichage */
    List<ExchangeDestination> findByTenantIdAndDeletedFalseOrderBySortOrderAscLabelAsc(String tenantId);

    /** @return la destination de ce code dans ce tenant */
    Optional<ExchangeDestination> findByTenantIdAndCodeAndDeletedFalse(String tenantId, String code);

    /** @return la destination d'identifiant donné dans ce tenant */
    Optional<ExchangeDestination> findByIdAndTenantIdAndDeletedFalse(UUID id, String tenantId);

    /** @return nombre de destinations du tenant (détection du provisionnement) */
    long countByTenantIdAndDeletedFalse(String tenantId);
}
