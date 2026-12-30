package be.clinitrak.billing.domain;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

/** Historique des envois, borné au tenant. */
public interface ExportDeliveryRepository extends JpaRepository<ExportDelivery, UUID> {

    /** Derniers envois d'un tenant, du plus récent au plus ancien. */
    @Query("SELECT d FROM ExportDelivery d WHERE d.tenantId = :tenantId AND d.deletedAt IS NULL ORDER BY d.createdAt DESC")
    List<ExportDelivery> recent(@Param("tenantId") String tenantId, Pageable pageable);
}
