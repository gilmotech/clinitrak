package be.clinitrak.ethics.dto;

import java.util.List;
import java.util.UUID;

/**
 * Dossier de séance : ordre du jour avec, pour chaque point, l'avis (n° CE), ses experts et ses documents.
 *
 * @param meeting      réunion
 * @param participants membres convoqués
 * @param items        points d'ordre du jour détaillés
 */
public record MeetingDossierResponse(MeetingResponse meeting, List<MeetingParticipantResponse> participants,
                                     List<Item> items) {

    /**
     * Point d'ordre du jour détaillé.
     *
     * @param agendaItem point d'ordre du jour
     * @param review     avis examiné (null si le point n'est pas lié à un avis)
     * @param experts    membres affectés à l'avis
     * @param documents  documents de l'avis (demande initiale, amendements…)
     */
    public record Item(AgendaItemResponse agendaItem, EthicsReviewResponse review,
                       List<ReviewAssignmentResponse> experts, List<ReviewDocumentResponse> documents) {}
}
