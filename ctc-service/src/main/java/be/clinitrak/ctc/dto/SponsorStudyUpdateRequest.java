package be.clinitrak.ctc.dto;

import java.math.BigDecimal;
import java.util.Map;

/**
 * DTO de mise à jour d'une étude sponsor CUSL.
 *
 * @param projectManagerId UUID de l'utilisateur chef de projet
 * @param budgetTotal      budget total alloué à l'étude
 * @param customFields     valeurs des champs configurables ; absent = valeurs conservées, clé à {@code null} = valeur supprimée
 */
public record SponsorStudyUpdateRequest(
    String projectManagerId,
    BigDecimal budgetTotal,
    Map<String, Object> customFields
) {}
