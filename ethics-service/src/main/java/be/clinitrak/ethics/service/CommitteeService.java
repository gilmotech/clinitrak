package be.clinitrak.ethics.service;

import be.clinitrak.ethics.domain.entity.*;
import be.clinitrak.ethics.domain.enums.AssignmentRole;
import be.clinitrak.ethics.domain.repository.*;
import be.clinitrak.ethics.dto.*;
import be.clinitrak.ethics.exception.EthicsException;
import be.clinitrak.ethics.exception.EthicsNotFoundException;
import be.clinitrak.ethics.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Membres et experts du comité, affectations aux avis, documents des avis et participants aux réunions.
 *
 * <p>Tout est limité au tenant courant. Les documents sont des <em>références</em> vers
 * document-service : l'existence du document n'est pas vérifiée ici (pas d'appel inter-services).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CommitteeService {

    private final CommitteeMemberRepository memberRepository;
    private final ReviewAssignmentRepository assignmentRepository;
    private final ReviewDocumentRepository documentRepository;
    private final MeetingParticipantRepository participantRepository;
    private final EthicsReviewRepository reviewRepository;
    private final MeetingRepository meetingRepository;

    // ------------------------------------------------------------------ membres

    /**
     * Liste les membres et experts du tenant, par nom.
     *
     * @param includeInactive inclure les membres désactivés
     * @return membres
     */
    public List<CommitteeMemberResponse> listMembers(boolean includeInactive) {
        return memberRepository.findByTenantIdAndDeletedFalseOrderByFullName(tenant()).stream()
            .filter(m -> includeInactive || m.isActive())
            .map(CommitteeMemberResponse::from).toList();
    }

    /**
     * Ajoute un membre ou un expert.
     *
     * @param request données du membre
     * @return membre créé
     */
    @Transactional
    public CommitteeMemberResponse createMember(CommitteeMemberRequest request) {
        CommitteeMember m = new CommitteeMember();
        m.setTenantId(tenant());
        m.setActive(request.active() == null || request.active());
        apply(m, request);
        log.info("Membre du comité créé : {}", m.getId());
        return CommitteeMemberResponse.from(memberRepository.save(m));
    }

    /**
     * Modifie un membre ou un expert.
     *
     * @param id      identifiant
     * @param request nouvelles valeurs
     * @return membre modifié
     */
    @Transactional
    public CommitteeMemberResponse updateMember(UUID id, CommitteeMemberRequest request) {
        CommitteeMember m = member(id);
        apply(m, request);
        if (request.active() != null) {
            m.setActive(request.active());
        }
        return CommitteeMemberResponse.from(memberRepository.save(m));
    }

    /**
     * Retire un membre (suppression logique). L'historique des affectations et convocations est conservé ;
     * le membre disparaît des listes et ne peut plus être affecté.
     *
     * @param id identifiant
     */
    @Transactional
    public void deleteMember(UUID id) {
        CommitteeMember m = member(id);
        m.setDeleted(true);
        memberRepository.save(m);
    }

    private static void apply(CommitteeMember m, CommitteeMemberRequest r) {
        m.setFullName(r.fullName());
        m.setEmail(r.email());
        m.setSpecialty(r.specialty());
        m.setMemberRole(r.memberRole());
        m.setUserId(r.userId());
    }

    // ------------------------------------------------------------- affectations

    /**
     * Liste les experts affectés à un avis.
     *
     * @param reviewId avis
     * @return affectations
     */
    public List<ReviewAssignmentResponse> listAssignments(UUID reviewId) {
        UUID t = tenant();
        review(reviewId, t);
        return toAssignmentResponses(assignmentRepository.findByReviewIdAndTenantIdAndDeletedFalse(reviewId, t), t);
    }

    /**
     * Affecte un membre actif à un avis. Un seul rapporteur par avis : en désigner un nouveau remplace
     * l'ancien, et {@code rapporteurName} de l'avis est aligné sur le nom du membre.
     *
     * @param reviewId avis
     * @param request  membre et rôle
     * @return affectation
     * @throws EthicsException 409 si le membre est déjà affecté ou inactif, ou si l'avis a une décision finale
     */
    @Transactional
    public ReviewAssignmentResponse assign(UUID reviewId, ReviewAssignmentRequest request) {
        UUID t = tenant();
        EthicsReview review = review(reviewId, t);
        CommitteeMember m = member(request.memberId());
        if (!m.isActive()) {
            throw new EthicsException("Membre inactif : affectation impossible", HttpStatus.CONFLICT);
        }
        if (assignmentRepository.findByReviewIdAndMemberIdAndTenantIdAndDeletedFalse(reviewId, m.getId(), t).isPresent()) {
            throw new EthicsException("Ce membre est déjà affecté à cet avis", HttpStatus.CONFLICT);
        }
        if (request.role() == AssignmentRole.RAPPORTEUR) {
            assignmentRepository.findByReviewIdAndTenantIdAndDeletedFalse(reviewId, t).stream()
                .filter(a -> a.getAssignmentRole() == AssignmentRole.RAPPORTEUR)
                .forEach(a -> {
                    a.setAssignmentRole(AssignmentRole.REVIEWER);
                    assignmentRepository.save(a);
                });
            review.setRapporteurName(m.getFullName());
            reviewRepository.save(review);
        }
        ReviewAssignment a = new ReviewAssignment();
        a.setTenantId(t);
        a.setReviewId(reviewId);
        a.setMemberId(m.getId());
        a.setAssignmentRole(request.role());
        ReviewAssignment saved = assignmentRepository.save(a);
        log.info("Membre {} affecté à l'avis {} ({})", m.getId(), reviewId, request.role());
        return new ReviewAssignmentResponse(saved.getId(), CommitteeMemberResponse.from(m), saved.getAssignmentRole());
    }

    /**
     * Retire une affectation. Retirer le rapporteur vide {@code rapporteurName} de l'avis.
     *
     * @param reviewId     avis
     * @param assignmentId affectation
     */
    @Transactional
    public void unassign(UUID reviewId, UUID assignmentId) {
        UUID t = tenant();
        EthicsReview review = review(reviewId, t);
        ReviewAssignment a = assignmentRepository.findByIdAndReviewIdAndTenantIdAndDeletedFalse(assignmentId, reviewId, t)
            .orElseThrow(() -> new EthicsNotFoundException("Affectation", assignmentId));
        a.setDeleted(true);
        assignmentRepository.save(a);
        if (a.getAssignmentRole() == AssignmentRole.RAPPORTEUR) {
            review.setRapporteurName(null);
            reviewRepository.save(review);
        }
    }

    // ---------------------------------------------------------------- documents

    /**
     * Liste les documents rattachés à un avis.
     *
     * @param reviewId avis
     * @return documents
     */
    public List<ReviewDocumentResponse> listDocuments(UUID reviewId) {
        UUID t = tenant();
        review(reviewId, t);
        return documentRepository.findByReviewIdAndTenantIdAndDeletedFalse(reviewId, t).stream()
            .map(ReviewDocumentResponse::from).toList();
    }

    /**
     * Rattache un document (déjà déposé dans document-service) à un avis.
     *
     * @param reviewId avis
     * @param request  référence du document
     * @return référence créée
     * @throws EthicsException 409 si le document est déjà rattaché
     */
    @Transactional
    public ReviewDocumentResponse attachDocument(UUID reviewId, ReviewDocumentRequest request) {
        UUID t = tenant();
        review(reviewId, t);
        boolean exists = documentRepository.findByReviewIdAndTenantIdAndDeletedFalse(reviewId, t).stream()
            .anyMatch(d -> d.getDocumentId().equals(request.documentId()));
        if (exists) {
            throw new EthicsException("Document déjà rattaché à cet avis", HttpStatus.CONFLICT);
        }
        ReviewDocument d = new ReviewDocument();
        d.setTenantId(t);
        d.setReviewId(reviewId);
        d.setDocumentId(request.documentId());
        d.setDocumentKind(request.kind());
        d.setTitle(request.title());
        return ReviewDocumentResponse.from(documentRepository.save(d));
    }

    /**
     * Détache un document d'un avis (le fichier reste dans document-service).
     *
     * @param reviewId   avis
     * @param documentRefId identifiant de la référence
     */
    @Transactional
    public void detachDocument(UUID reviewId, UUID documentRefId) {
        UUID t = tenant();
        review(reviewId, t);
        ReviewDocument d = documentRepository.findByIdAndReviewIdAndTenantIdAndDeletedFalse(documentRefId, reviewId, t)
            .orElseThrow(() -> new EthicsNotFoundException("Document d'avis", documentRefId));
        d.setDeleted(true);
        documentRepository.save(d);
    }

    // ------------------------------------------------------------- participants

    /**
     * Liste les membres convoqués à une réunion.
     *
     * @param meetingId réunion
     * @return participants
     */
    public List<MeetingParticipantResponse> listParticipants(UUID meetingId) {
        UUID t = tenant();
        meeting(meetingId, t);
        return toParticipantResponses(participantRepository.findByMeetingIdAndTenantIdAndDeletedFalse(meetingId, t), t);
    }

    /**
     * Convoque un membre actif à une réunion non terminée.
     *
     * @param meetingId réunion
     * @param request   membre
     * @return participant
     */
    @Transactional
    public MeetingParticipantResponse addParticipant(UUID meetingId, MeetingParticipantRequest request) {
        UUID t = tenant();
        Meeting meeting = meeting(meetingId, t);
        assertOpen(meeting);
        CommitteeMember m = member(request.memberId());
        if (!m.isActive()) {
            throw new EthicsException("Membre inactif : convocation impossible", HttpStatus.CONFLICT);
        }
        if (participantRepository.findByMeetingIdAndMemberIdAndTenantIdAndDeletedFalse(meetingId, m.getId(), t).isPresent()) {
            throw new EthicsException("Membre déjà convoqué à cette réunion", HttpStatus.CONFLICT);
        }
        MeetingParticipant p = new MeetingParticipant();
        p.setTenantId(t);
        p.setMeetingId(meetingId);
        p.setMemberId(m.getId());
        participantRepository.save(p);
        return new MeetingParticipantResponse(CommitteeMemberResponse.from(m), null);
    }

    /**
     * Enregistre la présence d'un participant.
     *
     * @param meetingId réunion
     * @param memberId  membre
     * @param request   présence
     * @return participant
     */
    @Transactional
    public MeetingParticipantResponse setPresence(UUID meetingId, UUID memberId, PresenceRequest request) {
        UUID t = tenant();
        meeting(meetingId, t);
        MeetingParticipant p = participantRepository.findByMeetingIdAndMemberIdAndTenantIdAndDeletedFalse(meetingId, memberId, t)
            .orElseThrow(() -> new EthicsNotFoundException("Participant", memberId));
        p.setPresent(request.present());
        participantRepository.save(p);
        return new MeetingParticipantResponse(CommitteeMemberResponse.from(member(memberId)), p.getPresent());
    }

    /**
     * Retire un membre de la liste des convoqués d'une réunion non terminée.
     *
     * @param meetingId réunion
     * @param memberId  membre
     */
    @Transactional
    public void removeParticipant(UUID meetingId, UUID memberId) {
        UUID t = tenant();
        assertOpen(meeting(meetingId, t));
        MeetingParticipant p = participantRepository.findByMeetingIdAndMemberIdAndTenantIdAndDeletedFalse(meetingId, memberId, t)
            .orElseThrow(() -> new EthicsNotFoundException("Participant", memberId));
        p.setDeleted(true);
        participantRepository.save(p);
    }

    // ----------------------------------------------------------------- helpers

    /**
     * Construit les réponses d'affectation (avec membres) pour une liste d'affectations.
     *
     * @param assignments affectations
     * @param tenantId    tenant
     * @return réponses
     */
    List<ReviewAssignmentResponse> toAssignmentResponses(List<ReviewAssignment> assignments, UUID tenantId) {
        Map<UUID, CommitteeMember> members = membersById(assignments.stream().map(ReviewAssignment::getMemberId).toList(), tenantId);
        return assignments.stream()
            .filter(a -> members.containsKey(a.getMemberId()))
            .map(a -> new ReviewAssignmentResponse(a.getId(), CommitteeMemberResponse.from(members.get(a.getMemberId())), a.getAssignmentRole()))
            .toList();
    }

    /**
     * Construit les réponses de participants (avec membres).
     *
     * @param participants participants
     * @param tenantId     tenant
     * @return réponses
     */
    List<MeetingParticipantResponse> toParticipantResponses(List<MeetingParticipant> participants, UUID tenantId) {
        Map<UUID, CommitteeMember> members = membersById(participants.stream().map(MeetingParticipant::getMemberId).toList(), tenantId);
        return participants.stream()
            .filter(p -> members.containsKey(p.getMemberId()))
            .map(p -> new MeetingParticipantResponse(CommitteeMemberResponse.from(members.get(p.getMemberId())), p.getPresent()))
            .toList();
    }

    private Map<UUID, CommitteeMember> membersById(List<UUID> ids, UUID tenantId) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return memberRepository.findByIdInAndTenantIdAndDeletedFalse(ids, tenantId).stream()
            .collect(Collectors.toMap(CommitteeMember::getId, Function.identity()));
    }

    private static void assertOpen(Meeting meeting) {
        if (meeting.getStatus() == be.clinitrak.ethics.domain.enums.MeetingStatus.COMPLETED
            || meeting.getStatus() == be.clinitrak.ethics.domain.enums.MeetingStatus.CANCELLED) {
            throw new EthicsException("Réunion au statut final " + meeting.getStatus() + " : modification impossible",
                HttpStatus.CONFLICT);
        }
    }

    private CommitteeMember member(UUID id) {
        return memberRepository.findByIdAndTenantIdAndDeletedFalse(id, tenant())
            .orElseThrow(() -> new EthicsNotFoundException("Membre du comité", id));
    }

    private EthicsReview review(UUID id, UUID tenantId) {
        return reviewRepository.findByIdAndTenantIdAndDeletedFalse(id, tenantId)
            .orElseThrow(() -> new EthicsNotFoundException("Avis CE", id));
    }

    private Meeting meeting(UUID id, UUID tenantId) {
        return meetingRepository.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> new EthicsNotFoundException("Réunion", id));
    }

    private static UUID tenant() {
        String s = TenantContext.getTenantId();
        if (s == null || s.isBlank()) {
            throw new EthicsException("Tenant non résolu — vérifiez le header X-Tenant-ID ou le token JWT");
        }
        try {
            return UUID.fromString(s);
        } catch (IllegalArgumentException e) {
            throw new EthicsException("Identifiant de tenant invalide : " + s);
        }
    }
}
