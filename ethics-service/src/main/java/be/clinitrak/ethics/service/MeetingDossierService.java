package be.clinitrak.ethics.service;

import be.clinitrak.ethics.domain.entity.ReviewAssignment;
import be.clinitrak.ethics.domain.entity.ReviewDocument;
import be.clinitrak.ethics.domain.repository.MeetingParticipantRepository;
import be.clinitrak.ethics.domain.repository.ReviewAssignmentRepository;
import be.clinitrak.ethics.domain.repository.ReviewDocumentRepository;
import be.clinitrak.ethics.dto.*;
import be.clinitrak.ethics.exception.EthicsException;
import be.clinitrak.ethics.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Dossier de séance : pour une réunion, l'ordre du jour avec, par point, l'avis (n° CE),
 * les experts affectés et les documents (demande initiale, amendements…).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MeetingDossierService {

    private final MeetingService meetingService;
    private final EthicsReviewService reviewService;
    private final CommitteeService committeeService;
    private final MeetingParticipantRepository participantRepository;
    private final ReviewAssignmentRepository assignmentRepository;
    private final ReviewDocumentRepository documentRepository;

    /**
     * Construit le dossier d'une réunion.
     *
     * @param meetingId réunion
     * @return dossier de séance
     * @throws be.clinitrak.ethics.exception.EthicsNotFoundException si la réunion n'existe pas dans le tenant
     */
    public MeetingDossierResponse getDossier(UUID meetingId) {
        UUID tenantId = tenant();
        MeetingResponse meeting = meetingService.getMeeting(meetingId);
        List<AgendaItemResponse> items = meetingService.getAgendaItems(meetingId);

        Set<UUID> reviewIds = items.stream().map(AgendaItemResponse::reviewId)
            .filter(java.util.Objects::nonNull).collect(Collectors.toCollection(HashSet::new));
        Map<UUID, List<ReviewAssignment>> assignments = reviewIds.isEmpty() ? Map.of()
            : assignmentRepository.findByReviewIdInAndTenantIdAndDeletedFalse(reviewIds, tenantId).stream()
                .collect(Collectors.groupingBy(ReviewAssignment::getReviewId));
        Map<UUID, List<ReviewDocument>> documents = reviewIds.isEmpty() ? Map.of()
            : documentRepository.findByReviewIdInAndTenantIdAndDeletedFalse(reviewIds, tenantId).stream()
                .collect(Collectors.groupingBy(ReviewDocument::getReviewId));

        List<MeetingDossierResponse.Item> detailed = items.stream().map(i -> {
            UUID rid = i.reviewId();
            if (rid == null) {
                return new MeetingDossierResponse.Item(i, null, List.of(), List.of());
            }
            return new MeetingDossierResponse.Item(i, reviewService.getReview(rid),
                committeeService.toAssignmentResponses(assignments.getOrDefault(rid, List.of()), tenantId),
                documents.getOrDefault(rid, List.of()).stream().map(ReviewDocumentResponse::from).toList());
        }).toList();

        return new MeetingDossierResponse(meeting,
            committeeService.toParticipantResponses(
                participantRepository.findByMeetingIdAndTenantIdAndDeletedFalse(meetingId, tenantId), tenantId),
            detailed);
    }

    private static UUID tenant() {
        String s = TenantContext.getTenantId();
        if (s == null || s.isBlank()) {
            throw new EthicsException("Tenant non résolu — vérifiez le header X-Tenant-ID ou le token JWT");
        }
        return UUID.fromString(s);
    }
}
