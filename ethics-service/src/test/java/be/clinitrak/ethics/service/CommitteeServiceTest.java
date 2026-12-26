package be.clinitrak.ethics.service;

import be.clinitrak.ethics.domain.entity.*;
import be.clinitrak.ethics.domain.enums.*;
import be.clinitrak.ethics.domain.repository.*;
import be.clinitrak.ethics.dto.*;
import be.clinitrak.ethics.exception.EthicsException;
import be.clinitrak.ethics.exception.EthicsNotFoundException;
import be.clinitrak.ethics.mapper.EthicsMapper;
import be.clinitrak.ethics.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Experts du comité, affectations, documents, participants et lien point d'ordre du jour ↔ avis. */
@ExtendWith(MockitoExtension.class)
@DisplayName("Comité — experts, affectations, dossier de séance")
class CommitteeServiceTest {

    private static final UUID TENANT = UUID.randomUUID();
    private static final UUID REVIEW = UUID.randomUUID();
    private static final UUID STUDY = UUID.randomUUID();

    @Mock CommitteeMemberRepository members;
    @Mock ReviewAssignmentRepository assignments;
    @Mock ReviewDocumentRepository documents;
    @Mock MeetingParticipantRepository participants;
    @Mock EthicsReviewRepository reviews;
    @Mock MeetingRepository meetings;
    @Mock MeetingAgendaItemRepository agenda;
    @Mock EthicsMapper mapper;
    @Mock StudyReferenceService studyRefs;

    CommitteeService service;

    @BeforeEach
    void setUp() {
        TenantContext.setTenantId(TENANT.toString());
        service = new CommitteeService(members, assignments, documents, participants, reviews, meetings);
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private CommitteeMember member(String name, boolean active) {
        CommitteeMember m = new CommitteeMember();
        m.setId(UUID.randomUUID());
        m.setFullName(name);
        m.setMemberRole(MemberRole.EXPERT);
        m.setActive(active);
        return m;
    }

    private EthicsReview review() {
        EthicsReview r = new EthicsReview();
        r.setStudyId(STUDY);
        when(reviews.findByIdAndTenantIdAndDeletedFalse(REVIEW, TENANT)).thenReturn(Optional.of(r));
        return r;
    }

    private static void assertConflict(Runnable r) {
        assertThatThrownBy(r::run).isInstanceOf(EthicsException.class)
            .extracting(e -> ((EthicsException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    @DisplayName("Un nouveau rapporteur remplace l'ancien et aligne rapporteurName")
    void rapporteurReplaced() {
        EthicsReview review = review();
        CommitteeMember dr = member("Dr Martin", true);
        ReviewAssignment old = new ReviewAssignment();
        old.setAssignmentRole(AssignmentRole.RAPPORTEUR);
        when(members.findByIdAndTenantIdAndDeletedFalse(dr.getId(), TENANT)).thenReturn(Optional.of(dr));
        when(assignments.findByReviewIdAndMemberIdAndTenantIdAndDeletedFalse(REVIEW, dr.getId(), TENANT)).thenReturn(Optional.empty());
        when(assignments.findByReviewIdAndTenantIdAndDeletedFalse(REVIEW, TENANT)).thenReturn(List.of(old));
        when(assignments.save(any(ReviewAssignment.class))).thenAnswer(i -> i.getArgument(0));

        ReviewAssignmentResponse r = service.assign(REVIEW, new ReviewAssignmentRequest(dr.getId(), AssignmentRole.RAPPORTEUR));

        assertThat(old.getAssignmentRole()).isEqualTo(AssignmentRole.REVIEWER);
        assertThat(review.getRapporteurName()).isEqualTo("Dr Martin");
        assertThat(r.role()).isEqualTo(AssignmentRole.RAPPORTEUR);
    }

    @Test
    @DisplayName("Affectation refusée : membre inactif, déjà affecté, inconnu du tenant")
    void assignRefusals() {
        review();
        CommitteeMember inactive = member("X", false);
        when(members.findByIdAndTenantIdAndDeletedFalse(inactive.getId(), TENANT)).thenReturn(Optional.of(inactive));
        assertConflict(() -> service.assign(REVIEW, new ReviewAssignmentRequest(inactive.getId(), AssignmentRole.REVIEWER)));

        CommitteeMember dup = member("Y", true);
        when(members.findByIdAndTenantIdAndDeletedFalse(dup.getId(), TENANT)).thenReturn(Optional.of(dup));
        when(assignments.findByReviewIdAndMemberIdAndTenantIdAndDeletedFalse(REVIEW, dup.getId(), TENANT))
            .thenReturn(Optional.of(new ReviewAssignment()));
        assertConflict(() -> service.assign(REVIEW, new ReviewAssignmentRequest(dup.getId(), AssignmentRole.REVIEWER)));

        UUID other = UUID.randomUUID();
        when(members.findByIdAndTenantIdAndDeletedFalse(other, TENANT)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.assign(REVIEW, new ReviewAssignmentRequest(other, AssignmentRole.REVIEWER)))
            .isInstanceOf(EthicsNotFoundException.class);
    }

    @Test
    @DisplayName("Retirer le rapporteur vide rapporteurName")
    void unassignRapporteur() {
        EthicsReview review = review();
        review.setRapporteurName("Dr Martin");
        ReviewAssignment a = new ReviewAssignment();
        a.setAssignmentRole(AssignmentRole.RAPPORTEUR);
        UUID id = UUID.randomUUID();
        when(assignments.findByIdAndReviewIdAndTenantIdAndDeletedFalse(id, REVIEW, TENANT)).thenReturn(Optional.of(a));

        service.unassign(REVIEW, id);

        assertThat(a.isDeleted()).isTrue();
        assertThat(review.getRapporteurName()).isNull();
    }

    @Test
    @DisplayName("Un document ne se rattache qu'une fois à un avis")
    void documentTwice() {
        review();
        UUID doc = UUID.randomUUID();
        ReviewDocument existing = new ReviewDocument();
        existing.setDocumentId(doc);
        when(documents.findByReviewIdAndTenantIdAndDeletedFalse(REVIEW, TENANT)).thenReturn(List.of(existing));
        assertConflict(() -> service.attachDocument(REVIEW,
            new ReviewDocumentRequest(doc, ReviewDocumentKind.INITIAL_REQUEST, "Demande initiale")));
    }

    @Test
    @DisplayName("Réunion terminée : plus de convocation")
    void participantOnFinalMeeting() {
        Meeting m = new Meeting();
        m.setStatus(MeetingStatus.COMPLETED);
        UUID id = UUID.randomUUID();
        when(meetings.findByIdAndTenantId(id, TENANT)).thenReturn(Optional.of(m));
        assertConflict(() -> service.addParticipant(id, new MeetingParticipantRequest(UUID.randomUUID())));
    }

    @Test
    @DisplayName("Point d'ordre du jour : l'avis doit porter sur l'étude du point")
    void agendaReviewMustMatchStudy() {
        MeetingService meetingService = new MeetingService(meetings, agenda, mapper, studyRefs, reviews);
        Meeting m = new Meeting();
        m.setStatus(MeetingStatus.PLANNED);
        UUID meetingId = UUID.randomUUID();
        when(meetings.findByIdAndTenantId(meetingId, TENANT)).thenReturn(Optional.of(m));
        review(); // étude STUDY

        UUID otherStudy = UUID.randomUUID();
        assertThatThrownBy(() -> meetingService.addAgendaItem(meetingId,
            new AgendaItemRequest(otherStudy, REVIEW, 1, "ETUDE", 15, null)))
            .isInstanceOf(EthicsException.class).hasMessageContaining("ne porte pas sur l'étude");
    }

    @Test
    @DisplayName("Décision d'un point : seulement pendant ou après la séance")
    void agendaDecisionTiming() {
        MeetingService meetingService = new MeetingService(meetings, agenda, mapper, studyRefs, reviews);
        Meeting m = new Meeting();
        m.setStatus(MeetingStatus.PLANNED);
        UUID meetingId = UUID.randomUUID();
        when(meetings.findByIdAndTenantId(meetingId, TENANT)).thenReturn(Optional.of(m));
        assertConflict(() -> meetingService.recordAgendaDecision(meetingId, UUID.randomUUID(),
            new AgendaItemDecisionRequest(ReviewDecision.APPROVED, null)));
    }
}
