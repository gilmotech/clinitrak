package be.clinitrak.ethics.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/**
 * Convoque un membre à une réunion.
 *
 * @param memberId membre du comité (obligatoire)
 */
public record MeetingParticipantRequest(@NotNull UUID memberId) {}
