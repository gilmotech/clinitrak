package be.clinitrak.ethics.dto;

import be.clinitrak.ethics.domain.enums.AssignmentRole;

import java.util.UUID;

/**
 * Affectation d'un membre à un avis.
 *
 * @param id     identifiant de l'affectation
 * @param member membre affecté
 * @param role   rôle sur l'avis
 */
public record ReviewAssignmentResponse(UUID id, CommitteeMemberResponse member, AssignmentRole role) {}
