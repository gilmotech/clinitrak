package be.clinitrak.billing.domain;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Accès aux factures, toujours bornés au tenant. */
public interface InvoiceRepository extends JpaRepository<Invoice, UUID> {

    /** Facture non supprimée d'un tenant. */
    @Query("SELECT i FROM Invoice i WHERE i.id = :id AND i.tenantId = :tenantId AND i.deletedAt IS NULL")
    Optional<Invoice> findActive(@Param("id") UUID id, @Param("tenantId") String tenantId);

    /** Recherche paginée, filtres optionnels. */
    @Query("""
        SELECT i FROM Invoice i WHERE i.tenantId = :tenantId AND i.deletedAt IS NULL
          AND (:status IS NULL OR i.status = :status)
          AND (:studyId IS NULL OR i.studyId = :studyId)
          AND (:docType IS NULL OR i.docType = :docType)
        ORDER BY i.createdAt DESC""")
    Page<Invoice> search(@Param("tenantId") String tenantId, @Param("status") InvoiceStatus status,
                         @Param("studyId") String studyId, @Param("docType") DocumentType docType, Pageable pageable);

    /** Recherche limitée aux documents d'une origine créés par un utilisateur (pharmacie, éthique). */
    @Query("""
        SELECT i FROM Invoice i WHERE i.tenantId = :tenantId AND i.deletedAt IS NULL
          AND i.origin = :origin AND i.createdBy = :createdBy
          AND (:status IS NULL OR i.status = :status)
          AND (:studyId IS NULL OR i.studyId = :studyId)
          AND (:docType IS NULL OR i.docType = :docType)
        ORDER BY i.createdAt DESC""")
    Page<Invoice> searchOwn(@Param("tenantId") String tenantId, @Param("status") InvoiceStatus status,
                            @Param("studyId") String studyId, @Param("docType") DocumentType docType,
                            @Param("origin") InvoiceOrigin origin, @Param("createdBy") String createdBy, Pageable pageable);

    /** Notes de crédit non supprimées d'une facture (annulées comprises : à filtrer par l'appelant). */
    @Query("SELECT i FROM Invoice i WHERE i.tenantId = :tenantId AND i.creditedInvoiceId = :invoiceId "
        + "AND i.deletedAt IS NULL ORDER BY i.createdAt")
    java.util.List<Invoice> findCreditNotes(@Param("tenantId") String tenantId, @Param("invoiceId") UUID invoiceId);

    /** Nombre de factures non annulées déjà générées pour un contrat. */
    @Query("SELECT COUNT(i) FROM Invoice i WHERE i.tenantId = :tenantId AND i.contractId = :contractId "
        + "AND i.deletedAt IS NULL AND i.status <> 'CANCELLED'")
    long countForContract(@Param("tenantId") String tenantId, @Param("contractId") String contractId);

    /** Total HT déjà facturé (hors annulées) pour un contrat. */
    @Query("SELECT COALESCE(SUM(i.totalExclVat), 0) FROM Invoice i WHERE i.tenantId = :tenantId "
        + "AND i.contractId = :contractId AND i.deletedAt IS NULL AND i.status <> 'CANCELLED'")
    java.math.BigDecimal sumExclForContract(@Param("tenantId") String tenantId, @Param("contractId") String contractId);

    /** Documents numérotés (donc émis, ensuite éventuellement payés ou annulés) d'un tenant, par date d'émission. */
    @Query("SELECT i FROM Invoice i WHERE i.tenantId = :tenantId AND i.deletedAt IS NULL AND i.invoiceNumber IS NOT NULL "
        + "AND i.issueDate BETWEEN :from AND :to ORDER BY i.issueDate, i.invoiceNumber")
    List<Invoice> findNumberedBetween(@Param("tenantId") String tenantId, @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** Rangs des échéances d'un contrat déjà facturées (brouillons et factures non annulées). */
    @Query("SELECT i.contractInstallment FROM Invoice i WHERE i.tenantId = :tenantId AND i.contractId = :contractId "
        + "AND i.contractInstallment IS NOT NULL AND i.deletedAt IS NULL AND i.status <> 'CANCELLED'")
    java.util.List<Integer> findInvoicedInstallments(@Param("tenantId") String tenantId, @Param("contractId") String contractId);

    /** Factures émises dont l'échéance est dépassée. */
    @Query("SELECT COUNT(i) FROM Invoice i WHERE i.tenantId = :tenantId AND i.deletedAt IS NULL "
        + "AND i.status = 'ISSUED' AND i.dueDate < :today")
    long countOverdue(@Param("tenantId") String tenantId, @Param("today") LocalDate today);
}
