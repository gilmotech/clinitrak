package be.clinitrak.ethics.dto;

import be.clinitrak.ethics.domain.enums.AssignmentRole;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/**
 * Affectation d'un membre à un avis.
 *
 * @param memberId membre du comité (obligatoire)
 * @param role     rôle sur l'avis (obligatoire)
 */
public record ReviewAssignmentRequest(@NotNull UUID memberId, @NotNull AssignmentRole role) {}
