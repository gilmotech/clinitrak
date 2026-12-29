package be.clinitrak.ctc.dto;

import be.clinitrak.ctc.domain.enums.EventType;
import be.clinitrak.ctc.domain.enums.Severity;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

/**
 * DTO de modification d'un événement qualité (remplacement des champs éditables).
 *
 * @param eventType        type d'événement (obligatoire)
 * @param eventDate        date de l'événement (obligatoire)
 * @param severity         sévérité (obligatoire)
 * @param description      description (obligatoire)
 * @param rootCause        analyse de la cause racine
 * @param correctiveAction action corrective
 */
public record QualityEventUpdateRequest(
    @NotNull EventType eventType,
    @NotNull LocalDate eventDate,
    @NotNull Severity severity,
    @NotBlank String description,
    String rootCause,
    String correctiveAction
) {}
