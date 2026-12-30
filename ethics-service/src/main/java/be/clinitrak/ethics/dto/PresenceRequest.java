package be.clinitrak.ethics.dto;

import jakarta.validation.constraints.NotNull;

/**
 * Présence constatée d'un participant.
 *
 * @param present {@code true} présent, {@code false} absent (obligatoire)
 */
public record PresenceRequest(@NotNull Boolean present) {}
