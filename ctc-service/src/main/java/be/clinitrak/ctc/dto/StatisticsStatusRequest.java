package be.clinitrak.ctc.dto;

import be.clinitrak.ctc.domain.enums.StatisticsStatus;
import jakarta.validation.constraints.NotNull;

/**
 * DTO de changement de statut d'une demande statistique.
 *
 * @param status nouveau statut (obligatoire)
 */
public record StatisticsStatusRequest(@NotNull StatisticsStatus status) {}
