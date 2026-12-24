package be.clinitrak.study.dto;

import be.clinitrak.study.domain.enums.PatientStatus;
import jakarta.validation.constraints.NotNull;

/**
 * Changement de statut d'un patient.
 *
 * @param status nouveau statut (transition vérifiée côté service)
 */
public record PatientStatusRequest(@NotNull(message = "Le nouveau statut est obligatoire") PatientStatus status) {}
