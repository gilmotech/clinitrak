package be.clinitrak.ethics.domain.repository;

import be.clinitrak.ethics.domain.entity.ReviewAssignment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Accès aux données ReviewAssignment. */
@Repository
public interface ReviewAssignmentRepository extends JpaRepository<ReviewAssignment, UUID> {
    List<ReviewAssignment> findByReviewIdAndTenantIdAndDeletedFalse(UUID reviewId, UUID tenantId);

    Optional<ReviewAssignment> findByIdAndReviewIdAndTenantIdAndDeletedFalse(UUID id, UUID reviewId, UUID tenantId);

    Optional<ReviewAssignment> findByReviewIdAndMemberIdAndTenantIdAndDeletedFalse(UUID reviewId, UUID memberId, UUID tenantId);

    List<ReviewAssignment> findByReviewIdInAndTenantIdAndDeletedFalse(java.util.Collection<UUID> reviewIds, UUID tenantId);
}
