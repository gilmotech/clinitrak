package be.clinitrak.ethics.domain.repository;

import be.clinitrak.ethics.domain.entity.CommitteeMember;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Accès aux données CommitteeMember. */
@Repository
public interface CommitteeMemberRepository extends JpaRepository<CommitteeMember, UUID> {
    List<CommitteeMember> findByTenantIdAndDeletedFalseOrderByFullName(UUID tenantId);

    Optional<CommitteeMember> findByIdAndTenantIdAndDeletedFalse(UUID id, UUID tenantId);

    List<CommitteeMember> findByIdInAndTenantIdAndDeletedFalse(java.util.Collection<UUID> ids, UUID tenantId);
}
