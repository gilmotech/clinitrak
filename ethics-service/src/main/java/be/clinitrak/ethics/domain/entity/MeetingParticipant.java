package be.clinitrak.ethics.domain.entity;

import be.clinitrak.ethics.domain.enums.*;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

/** Membre convoqué à une réunion du comité, avec sa présence. */
@Getter
@Setter
@Entity
@Table(name = "meeting_participants")
public class MeetingParticipant extends BaseEntity {

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "meeting_id", nullable = false)
    private UUID meetingId;

    @Column(name = "member_id", nullable = false)
    private UUID memberId;

    /** Présence constatée ; null tant que la réunion n'a pas eu lieu. */
    @Column(name = "present")
    private Boolean present;
}
