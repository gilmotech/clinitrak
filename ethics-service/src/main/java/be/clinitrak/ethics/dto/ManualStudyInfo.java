package be.clinitrak.ethics.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Informations d'étude saisies à la main (mode autonome, sans module CTC) ou en repli.
 *
 * @param title                 titre de l'étude (obligatoire)
 * @param studyNumber           numéro d'étude
 * @param acronym               acronyme
 * @param principalInvestigator investigateur principal
 * @param sponsor               promoteur
 */
public record ManualStudyInfo(
    @NotBlank(message = "Le titre de l'étude est obligatoire") String title,
    String studyNumber,
    String acronym,
    String principalInvestigator,
    String sponsor
) {}
