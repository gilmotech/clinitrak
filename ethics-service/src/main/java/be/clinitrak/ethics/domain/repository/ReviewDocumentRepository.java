package be.clinitrak.ethics.domain.repository;

import be.clinitrak.ethics.domain.entity.ReviewDocument;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Accès aux données ReviewDocument. */
@Repository
public interface ReviewDocumentRepository extends JpaRepository<ReviewDocument, UUID> {
    List<ReviewDocument> findByReviewIdAndTenantIdAndDeletedFalse(UUID reviewId, UUID tenantId);

    Optional<ReviewDocument> findByIdAndReviewIdAndTenantIdAndDeletedFalse(UUID id, UUID reviewId, UUID tenantId);

    List<ReviewDocument> findByReviewIdInAndTenantIdAndDeletedFalse(java.util.Collection<UUID> reviewIds, UUID tenantId);
}
