package be.clinitrak.ctc.dto;

import be.clinitrak.ctc.domain.enums.RegulatoryStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * DTO de réponse pour une étude sponsor CUSL.
 *
 * @param id                    identifiant UUID de l'entrée sponsor
 * @param studyId               identifiant de l'étude dans le study-service
 * @param projectManagerId      UUID du chef de projet
 * @param craIds                liste des UUID des CRA assignés
 * @param budgetTotal           budget total alloué
 * @param budgetSpent           montant déjà dépensé
 * @param milestones            jalons JSON libres
 * @param regulatoryStatus      statut réglementaire
 * @param regulatoryStatusLabel libellé français du statut réglementaire
 * @param customFields         valeurs des champs configurables lisibles par l'utilisateur courant
 * @param createdAt             timestamp de création
 */
public record SponsorStudyResponse(
    UUID id,
    String studyId,
    String projectManagerId,
    List<String> craIds,
    BigDecimal budgetTotal,
    BigDecimal budgetSpent,
    String milestones,
    RegulatoryStatus regulatoryStatus,
    String regulatoryStatusLabel,
    Map<String, Object> customFields,
    LocalDateTime createdAt
) {

    /**
     * @param values valeurs de champs configurables à exposer
     * @return une copie de la réponse avec ces valeurs
     */
    public SponsorStudyResponse withCustomFields(Map<String, Object> values) {
        return new SponsorStudyResponse(id, studyId, projectManagerId, craIds, budgetTotal, budgetSpent, milestones,
            regulatoryStatus, regulatoryStatusLabel, values, createdAt);
    }
}
