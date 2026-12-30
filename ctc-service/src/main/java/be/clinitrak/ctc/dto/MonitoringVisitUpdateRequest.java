package be.clinitrak.ctc.dto;

import be.clinitrak.ctc.domain.enums.VisitType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

/**
 * DTO de modification d'une visite de monitoring (remplacement des champs éditables).
 *
 * @param visitDate          date de la visite (obligatoire)
 * @param visitType          type de visite (obligatoire)
 * @param monitorName        nom du CRA (obligatoire)
 * @param findings           constats de la visite
 * @param correctionDeadline date limite de correction des écarts
 * @param report             rapport de visite
 */
public record MonitoringVisitUpdateRequest(
    @NotNull LocalDate visitDate,
    @NotNull VisitType visitType,
    @NotBlank String monitorName,
    String findings,
    LocalDate correctionDeadline,
    String report
) {}
