package be.clinitrak.ctc.dto;

import be.clinitrak.ctc.domain.enums.VisitStatus;
import jakarta.validation.constraints.NotNull;

/**
 * DTO de changement de statut d'une visite de monitoring.
 *
 * @param status nouveau statut (obligatoire)
 */
public record VisitStatusRequest(@NotNull VisitStatus status) {}
