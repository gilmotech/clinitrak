package be.clinitrak.billing.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

/** Paramètres de facturation, bornés au tenant. */
public interface BillingSettingsRepository extends JpaRepository<BillingSettings, UUID> {

    /** Paramètres actifs d'un tenant. */
    @Query("SELECT s FROM BillingSettings s WHERE s.tenantId = :tenantId AND s.deletedAt IS NULL")
    Optional<BillingSettings> findForTenant(@Param("tenantId") String tenantId);
}
