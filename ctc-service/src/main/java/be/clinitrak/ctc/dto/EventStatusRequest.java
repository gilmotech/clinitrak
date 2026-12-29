package be.clinitrak.ctc.dto;

import be.clinitrak.ctc.domain.enums.EventStatus;
import jakarta.validation.constraints.NotNull;

/**
 * DTO de changement de statut d'un événement qualité.
 *
 * @param status nouveau statut (obligatoire)
 */
public record EventStatusRequest(@NotNull EventStatus status) {}
