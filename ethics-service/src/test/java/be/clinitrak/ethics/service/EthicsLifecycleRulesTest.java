package be.clinitrak.ethics.service;

import be.clinitrak.ethics.domain.entity.AnnualReport;
import be.clinitrak.ethics.domain.entity.EthicsReview;
import be.clinitrak.ethics.domain.entity.Meeting;
import be.clinitrak.ethics.domain.enums.AnnualReportStatus;
import be.clinitrak.ethics.domain.enums.MeetingStatus;
import be.clinitrak.ethics.domain.enums.ReviewDecision;
import be.clinitrak.ethics.domain.repository.*;
import be.clinitrak.ethics.dto.AnnualReportResponse;
import be.clinitrak.ethics.dto.DecisionUpdateRequest;
import be.clinitrak.ethics.dto.EthicsReviewResponse;
import be.clinitrak.ethics.exception.EthicsException;
import be.clinitrak.ethics.mapper.EthicsMapper;
import be.clinitrak.ethics.tenant.TenantContext;
import be.clinitrak.fields.CustomFields;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Règles de statut finaux des avis, réunions et rapports annuels. */
@ExtendWith(MockitoExtension.class)
@DisplayName("Ethics — règles de cycle de vie")
class EthicsLifecycleRulesTest {

    private static final UUID TENANT = UUID.randomUUID();
    private static final UUID ID = UUID.randomUUID();

    @Mock EthicsReviewRepository reviewRepo;
    @Mock SequenceGeneratorService sequence;
    @Mock EthicsMapper mapper;
    @Mock StudyReferenceService studyRefs;
    @Mock CustomFields customFields;
    @Mock MeetingRepository meetingRepo;
    @Mock MeetingAgendaItemRepository agendaRepo;
    @Mock AnnualReportRepository reportRepo;

    @BeforeEach
    void setTenant() {
        TenantContext.setTenantId(TENANT.toString());
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private static void assertConflict(Runnable r) {
        assertThatThrownBy(r::run).isInstanceOf(EthicsException.class)
            .extracting(e -> ((EthicsException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    @DisplayName("Avis : APPROVED, REJECTED et WITHDRAWN sont définitifs ; MORE_INFO_REQUESTED peut encore être décidé")
    void decisionFinality() {
        EthicsReviewService service = new EthicsReviewService(reviewRepo, sequence, mapper, studyRefs, customFields);
        for (ReviewDecision fin : new ReviewDecision[] {ReviewDecision.APPROVED, ReviewDecision.REJECTED, ReviewDecision.WITHDRAWN}) {
            EthicsReview r = new EthicsReview();
            r.setDecision(fin);
            when(reviewRepo.findByIdAndTenantIdAndDeletedFalse(ID, TENANT)).thenReturn(Optional.of(r));
            assertConflict(() -> service.updateDecision(ID,
                new DecisionUpdateRequest(ReviewDecision.APPROVED, LocalDate.now(), null, null, null)));
        }
        EthicsReviewResponse response = mock(EthicsReviewResponse.class);
        when(response.withCustomFields(any())).thenReturn(response);
        EthicsReview open = new EthicsReview();
        open.setDecision(ReviewDecision.MORE_INFO_REQUESTED);
        when(reviewRepo.findByIdAndTenantIdAndDeletedFalse(ID, TENANT)).thenReturn(Optional.of(open));
        when(reviewRepo.save(open)).thenReturn(open);
        when(mapper.toResponse(open)).thenReturn(response);
        service.updateDecision(ID, new DecisionUpdateRequest(ReviewDecision.APPROVED, LocalDate.now(), null, null, null));
        assertThat(open.getDecision()).isEqualTo(ReviewDecision.APPROVED);
    }

    @Test
    @DisplayName("Réunion : clôturée ou annulée = définitive (statut et modification refusés)")
    void meetingFinality() {
        MeetingService service = new MeetingService(meetingRepo, agendaRepo, mapper, studyRefs, reviewRepo);
        Meeting m = new Meeting();
        m.setStatus(MeetingStatus.PLANNED);
        when(meetingRepo.findByIdAndTenantId(ID, TENANT)).thenReturn(Optional.of(m));

        service.updateMeetingStatus(ID, MeetingStatus.COMPLETED);
        assertThat(m.getStatus()).isEqualTo(MeetingStatus.COMPLETED);
        service.updateMeetingStatus(ID, MeetingStatus.COMPLETED); // identique : sans effet
        assertConflict(() -> service.updateMeetingStatus(ID, MeetingStatus.PLANNED));
    }

    @Test
    @DisplayName("Rapport annuel : réception, examen et dispense suivent le cycle")
    void annualReportCycle() {
        AnnualReportService service = new AnnualReportService(reportRepo, mapper, studyRefs);
        AnnualReport r = new AnnualReport();
        r.setTenantId(TENANT);
        r.setStatus(AnnualReportStatus.PENDING);
        r.setDueDate(LocalDate.now().plusDays(10));
        when(mapper.toAnnualReportResponse(r)).thenReturn(mock(AnnualReportResponse.class));
        when(reportRepo.findById(ID)).thenReturn(Optional.of(r));
        when(reportRepo.save(r)).thenReturn(r);

        assertConflict(() -> service.updateStatus(ID, AnnualReportStatus.REVIEWED)); // pas encore reçu
        service.markReceived(ID, LocalDate.now());
        assertConflict(() -> service.markReceived(ID, LocalDate.now())); // déjà reçu
        service.updateStatus(ID, AnnualReportStatus.REVIEWED);
        assertThat(r.getStatus()).isEqualTo(AnnualReportStatus.REVIEWED);
        assertConflict(() -> service.updateStatus(ID, AnnualReportStatus.WAIVED));
        assertThatThrownBy(() -> service.updateStatus(ID, AnnualReportStatus.OVERDUE)).isInstanceOf(EthicsException.class);
    }
}
