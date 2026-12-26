package be.clinitrak.billing.domain;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

/** Compteurs de numérotation, lus avec verrou pour éviter deux numéros identiques. */
public interface InvoiceSequenceRepository extends JpaRepository<InvoiceSequence, InvoiceSequence.Key> {

    /** Lit le compteur avec verrou d'écriture. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM InvoiceSequence s WHERE s.tenantId = :tenantId AND s.year = :year AND s.docType = :docType")
    Optional<InvoiceSequence> lockFor(@Param("tenantId") String tenantId, @Param("year") int year,
                                      @Param("docType") String docType);
}
