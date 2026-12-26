package be.clinitrak.ctc.dto;

import be.clinitrak.ctc.domain.enums.AnalysisType;
import be.clinitrak.ctc.domain.enums.DataFormat;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

/**
 * DTO de modification d'une demande statistique (remplacement des champs éditables).
 *
 * @param requestorName nom du demandeur (obligatoire)
 * @param deadline      date limite de livraison (obligatoire)
 * @param analysisType  type d'analyse (obligatoire)
 * @param dataFormat    format de sortie (obligatoire)
 */
public record StatisticsRequestUpdateRequest(
    @NotBlank String requestorName,
    @NotNull LocalDate deadline,
    @NotNull AnalysisType analysisType,
    @NotNull DataFormat dataFormat
) {}
