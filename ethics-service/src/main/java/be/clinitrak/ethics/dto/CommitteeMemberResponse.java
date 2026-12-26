package be.clinitrak.ethics.dto;

import be.clinitrak.ethics.domain.entity.CommitteeMember;
import be.clinitrak.ethics.domain.enums.MemberRole;

import java.util.UUID;

/**
 * Membre / expert du comité.
 *
 * @param id         identifiant
 * @param fullName   nom complet
 * @param email      contact
 * @param specialty  spécialité
 * @param memberRole rôle
 * @param userId     compte CliniTrak lié, éventuellement null
 * @param active     actif
 */
public record CommitteeMemberResponse(UUID id, String fullName, String email, String specialty,
                                      MemberRole memberRole, UUID userId, boolean active) {

    /** @param m entité @return réponse */
    public static CommitteeMemberResponse from(CommitteeMember m) {
        return new CommitteeMemberResponse(m.getId(), m.getFullName(), m.getEmail(), m.getSpecialty(),
            m.getMemberRole(), m.getUserId(), m.isActive());
    }
}
