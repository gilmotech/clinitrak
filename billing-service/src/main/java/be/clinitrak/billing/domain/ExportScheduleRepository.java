package be.clinitrak.billing.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Envois planifiés, bornés au tenant. */
public interface ExportScheduleRepository extends JpaRepository<ExportSchedule, UUID> {

    /** Envois planifiés actifs d'un tenant. */
    @Query("SELECT s FROM ExportSchedule s WHERE s.tenantId = :tenantId AND s.deletedAt IS NULL ORDER BY s.createdAt")
    List<ExportSchedule> findAllForTenant(@Param("tenantId") String tenantId);

    /** Un envoi planifié d'un tenant. */
    @Query("SELECT s FROM ExportSchedule s WHERE s.id = :id AND s.tenantId = :tenantId AND s.deletedAt IS NULL")
    Optional<ExportSchedule> findActive(@Param("id") UUID id, @Param("tenantId") String tenantId);
}
