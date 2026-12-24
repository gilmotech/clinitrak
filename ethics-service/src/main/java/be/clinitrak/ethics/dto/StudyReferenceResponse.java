package be.clinitrak.ethics.dto;

import java.util.UUID;

/**
 * Étude du référentiel local.
 *
 * @param studyId               identifiant à utiliser dans les avis, rapports et correspondances
 * @param studyNumber           numéro d'étude
 * @param title                 titre
 * @param acronym               acronyme
 * @param principalInvestigator investigateur principal
 * @param sponsor               promoteur
 * @param source                {@code MANUAL} ou {@code CTC}
 */
public record StudyReferenceResponse(
    UUID studyId, String studyNumber, String title, String acronym,
    String principalInvestigator, String sponsor, String source
) {}
