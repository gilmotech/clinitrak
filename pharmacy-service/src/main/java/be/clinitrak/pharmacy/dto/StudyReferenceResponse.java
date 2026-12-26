package be.clinitrak.pharmacy.dto;

/**
 * Étude du référentiel local.
 *
 * @param studyId               identifiant à utiliser dans les médicaments, stocks et dispensations
 * @param studyNumber           numéro d'étude
 * @param title                 titre
 * @param acronym               acronyme
 * @param principalInvestigator investigateur principal
 * @param sponsor               promoteur
 */
public record StudyReferenceResponse(
    String studyId, String studyNumber, String title, String acronym,
    String principalInvestigator, String sponsor
) {}
