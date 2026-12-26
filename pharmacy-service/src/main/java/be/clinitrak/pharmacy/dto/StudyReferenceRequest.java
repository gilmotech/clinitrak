package be.clinitrak.pharmacy.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Création / modification d'une étude du référentiel local.
 *
 * @param title                 titre (obligatoire)
 * @param studyNumber           numéro d'étude
 * @param acronym               acronyme
 * @param principalInvestigator investigateur principal
 * @param sponsor               promoteur
 */
public record StudyReferenceRequest(
    @NotBlank(message = "Le titre de l'étude est obligatoire") String title,
    String studyNumber,
    String acronym,
    String principalInvestigator,
    String sponsor
) {}
