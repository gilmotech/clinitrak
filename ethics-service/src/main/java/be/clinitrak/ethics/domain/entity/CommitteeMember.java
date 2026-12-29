package be.clinitrak.ethics.domain.entity;

import be.clinitrak.ethics.domain.enums.*;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

/** Membre ou expert du comité d'éthique d'un tenant. */
@Getter
@Setter
@Entity
@Table(name = "committee_members")
public class CommitteeMember extends BaseEntity {

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    /** Compte CliniTrak du membre, si c'est un utilisateur (null pour un expert externe). */
    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "full_name", nullable = false)
    private String fullName;

    @Column(name = "email")
    private String email;

    @Column(name = "specialty")
    private String specialty;

    @Enumerated(EnumType.STRING)
    @Column(name = "member_role", nullable = false, length = 30)
    private MemberRole memberRole;

    @Column(name = "active", nullable = false)
    private boolean active;
}
