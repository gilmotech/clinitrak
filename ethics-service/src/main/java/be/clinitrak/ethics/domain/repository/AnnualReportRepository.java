package be.clinitrak.ethics.domain.repository;

import be.clinitrak.ethics.domain.entity.AnnualReport;
import be.clinitrak.ethics.domain.enums.AnnualReportStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Repository pour les rapports annuels attendus par le Comité d'Éthique.
 */
@Repository
public interface AnnualReportRepository extends JpaRepository<AnnualReport, UUID> {

    /**
     * Retourne les rapports d'un tenant paginés, triés par date d'échéance croissante.
     *
     * @param tenantId identifiant du tenant
     * @param pageable paramètres de pagination
     * @return page de rapports
     */
    Page<AnnualReport> findByTenantIdOrderByDueDateAsc(UUID tenantId, Pageable pageable);

    /**
     * Retourne les rapports en attente ou en retard dont la date d'échéance est avant {@code dueBefore}.
     *
     * @param tenantId  identifiant du tenant
     * @param dueBefore date limite
     * @return liste des rapports dus
     */
    @Query("SELECT ar FROM AnnualReport ar WHERE ar.tenantId = :tenantId " +
           "AND ar.status IN ('PENDING', 'OVERDUE') AND ar.dueDate <= :dueBefore AND ar.deleted = false")
    List<AnnualReport> findDueReportsByTenant(
        @Param("tenantId") UUID tenantId,
        @Param("dueBefore") LocalDate dueBefore
    );

    /**
     * Rapports d'un statut dont l'échéance est antérieure à une date (tous tenants), hors supprimés.
     *
     * @param status  statut
     * @param dueDate date limite exclue
     * @return rapports concernés
     */
    List<AnnualReport> findByStatusAndDueDateBeforeAndDeletedFalse(AnnualReportStatus status, LocalDate dueDate);

    /**
     * Rapports encore ouverts (PENDING ou OVERDUE) d'un tenant.
     *
     * @param tenantId tenant
     * @return rapports ouverts
     */
    @Query("SELECT ar FROM AnnualReport ar WHERE ar.tenantId = :tenantId AND ar.status IN ('PENDING', 'OVERDUE') AND ar.deleted = false")
    List<AnnualReport> findOpenByTenant(@Param("tenantId") UUID tenantId);

    /**
     * Vérifie si un rapport existe déjà pour une étude, une année et un tenant donnés.
     *
     * @param studyId    identifiant de l'étude
     * @param reportYear année du rapport
     * @param tenantId   identifiant du tenant
     * @return true si le rapport existe déjà
     */
    boolean existsByStudyIdAndReportYearAndTenantId(UUID studyId, int reportYear, UUID tenantId);

    /**
     * Compte les rapports en retard pour un tenant.
     *
     * @param tenantId identifiant du tenant
     * @return nombre de rapports en retard
     */
    @Query("SELECT COUNT(ar) FROM AnnualReport ar WHERE ar.tenantId = :tenantId AND ar.status = 'OVERDUE' AND ar.deleted = false")
    long countOverdueByTenantId(@Param("tenantId") UUID tenantId);

    /**
     * Compte les rapports dont la date d'échéance est dans les X prochains jours.
     *
     * @param tenantId   identifiant du tenant
     * @param dueBefore  date limite
     * @return nombre de rapports dus prochainement
     */
    @Query("SELECT COUNT(ar) FROM AnnualReport ar WHERE ar.tenantId = :tenantId " +
           "AND ar.status IN ('PENDING', 'OVERDUE') AND ar.dueDate <= :dueBefore AND ar.deleted = false")
    long countDueSoonByTenantId(@Param("tenantId") UUID tenantId, @Param("dueBefore") LocalDate dueBefore);
}
