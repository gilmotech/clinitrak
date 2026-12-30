package be.clinitrak.billing.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Profils d'export, bornés au tenant. */
public interface ExportProfileRepository extends JpaRepository<ExportProfile, UUID> {

    /** Profils actifs d'un tenant, par nom. */
    @Query("SELECT p FROM ExportProfile p WHERE p.tenantId = :tenantId AND p.deletedAt IS NULL ORDER BY lower(p.name)")
    List<ExportProfile> findAllForTenant(@Param("tenantId") String tenantId);

    /** Un profil actif d'un tenant. */
    @Query("SELECT p FROM ExportProfile p WHERE p.id = :id AND p.tenantId = :tenantId AND p.deletedAt IS NULL")
    Optional<ExportProfile> findActive(@Param("id") UUID id, @Param("tenantId") String tenantId);

    /** Profil actif portant ce nom (insensible à la casse), pour refuser les doublons. */
    @Query("SELECT p FROM ExportProfile p WHERE p.tenantId = :tenantId AND p.deletedAt IS NULL AND lower(p.name) = lower(:name)")
    Optional<ExportProfile> findByName(@Param("tenantId") String tenantId, @Param("name") String name);
}
