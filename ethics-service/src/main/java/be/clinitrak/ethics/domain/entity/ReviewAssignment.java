package be.clinitrak.ethics.domain.entity;

import be.clinitrak.ethics.domain.enums.*;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

/** Affectation d'un membre du comité à un avis. */
@Getter
@Setter
@Entity
@Table(name = "review_assignments")
public class ReviewAssignment extends BaseEntity {

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "review_id", nullable = false)
    private UUID reviewId;

    @Column(name = "member_id", nullable = false)
    private UUID memberId;

    @Enumerated(EnumType.STRING)
    @Column(name = "assignment_role", nullable = false, length = 30)
    private AssignmentRole assignmentRole;
}
