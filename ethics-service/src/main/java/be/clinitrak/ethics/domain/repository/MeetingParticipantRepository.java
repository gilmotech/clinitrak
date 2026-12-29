package be.clinitrak.ethics.domain.repository;

import be.clinitrak.ethics.domain.entity.MeetingParticipant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Accès aux données MeetingParticipant. */
@Repository
public interface MeetingParticipantRepository extends JpaRepository<MeetingParticipant, UUID> {
    List<MeetingParticipant> findByMeetingIdAndTenantIdAndDeletedFalse(UUID meetingId, UUID tenantId);

    Optional<MeetingParticipant> findByMeetingIdAndMemberIdAndTenantIdAndDeletedFalse(UUID meetingId, UUID memberId, UUID tenantId);
}
