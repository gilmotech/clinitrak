package be.clinitrak.ethics.dto;

import be.clinitrak.ethics.domain.enums.MemberRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/**
 * Création ou modification d'un membre / expert du comité.
 *
 * @param fullName   nom complet (obligatoire)
 * @param email      adresse de contact (optionnelle)
 * @param specialty  spécialité ou domaine d'expertise
 * @param memberRole rôle dans le comité (obligatoire)
 * @param userId     compte CliniTrak lié (null pour un expert externe)
 * @param active     actif ; défaut {@code true} à la création
 */
public record CommitteeMemberRequest(
    @NotBlank String fullName,
    @Email String email,
    String specialty,
    @NotNull MemberRole memberRole,
    UUID userId,
    Boolean active
) {}
