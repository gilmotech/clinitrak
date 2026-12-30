package be.clinitrak.billing.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Destinations d'export, bornées au tenant. */
public interface ExportDestinationRepository extends JpaRepository<ExportDestination, UUID> {

    /** Destinations actives d'un tenant. */
    @Query("SELECT d FROM ExportDestination d WHERE d.tenantId = :tenantId AND d.deletedAt IS NULL ORDER BY lower(d.name)")
    List<ExportDestination> findAllForTenant(@Param("tenantId") String tenantId);

    /** Une destination active d'un tenant. */
    @Query("SELECT d FROM ExportDestination d WHERE d.id = :id AND d.tenantId = :tenantId AND d.deletedAt IS NULL")
    Optional<ExportDestination> findActive(@Param("id") UUID id, @Param("tenantId") String tenantId);

    /** Destination active portant ce nom (insensible à la casse). */
    @Query("SELECT d FROM ExportDestination d WHERE d.tenantId = :tenantId AND d.deletedAt IS NULL AND lower(d.name) = lower(:name)")
    Optional<ExportDestination> findByName(@Param("tenantId") String tenantId, @Param("name") String name);
}
