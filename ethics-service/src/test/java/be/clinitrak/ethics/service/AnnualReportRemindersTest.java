package be.clinitrak.ethics.service;

import be.clinitrak.ethics.domain.entity.AnnualReport;
import be.clinitrak.ethics.domain.enums.AnnualReportStatus;
import be.clinitrak.ethics.domain.repository.AnnualReportRepository;
import be.clinitrak.ethics.dto.AnnualReportReminder;
import be.clinitrak.ethics.exception.EthicsException;
import be.clinitrak.ethics.mapper.EthicsMapper;
import be.clinitrak.ethics.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Rappels de rapports annuels : fenêtres J-60 / J-30 / J-0 et passage en retard. */
@ExtendWith(MockitoExtension.class)
@DisplayName("Rapports annuels — rappels et retards")
class AnnualReportRemindersTest {

    @Mock AnnualReportRepository repo;
    @Mock EthicsMapper mapper;
    @Mock StudyReferenceService studies;
    AnnualReportService service;
    final UUID tenant = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new AnnualReportService(repo, mapper, studies);
        TenantContext.setTenantId(tenant.toString());
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private AnnualReport report(int daysFromNow, AnnualReportStatus status) {
        AnnualReport r = new AnnualReport();
        r.setTenantId(tenant);
        r.setStudyId(UUID.randomUUID());
        r.setReportYear(2026);
        r.setDueDate(LocalDate.now().plusDays(daysFromNow));
        r.setStatus(status);
        return r;
    }

    @Test
    @DisplayName("Chaque rapport reçoit le seuil de sa fenêtre, une seule fois")
    void windows() {
        AnnualReport far = report(90, AnnualReportStatus.PENDING);
        AnnualReport d45 = report(45, AnnualReportStatus.PENDING);
        AnnualReport d10 = report(10, AnnualReportStatus.PENDING);
        AnnualReport d10done = report(10, AnnualReportStatus.PENDING);
        d10done.setReminderSent30(true);
        AnnualReport late = report(-3, AnnualReportStatus.OVERDUE);
        when(repo.findOpenByTenant(tenant)).thenReturn(List.of(far, d45, d10, d10done, late));
        when(studies.findInfo(any())).thenReturn(Optional.empty());

        List<AnnualReportReminder> out = service.pendingReminders();

        assertThat(out).extracting(AnnualReportReminder::threshold).containsExactlyInAnyOrder("J-60", "J-30", "J-0");
        assertThat(out).noneMatch(r -> r.studyId().equals(far.getStudyId()) || r.studyId().equals(d10done.getStudyId()));
    }

    @Test
    @DisplayName("Un rapport déjà prévenu à J-60 mais devenu en retard passe bien en OVERDUE")
    void overdueEvenIfReminded() {
        AnnualReport r = report(-1, AnnualReportStatus.PENDING);
        r.setReminderSent60(true);
        when(repo.findByStatusAndDueDateBeforeAndDeletedFalse(eq(AnnualReportStatus.PENDING), any())).thenReturn(List.of(r));

        assertThat(service.refreshOverdue()).isEqualTo(1);
        assertThat(r.getStatus()).isEqualTo(AnnualReportStatus.OVERDUE);
    }

    @Test
    @DisplayName("Accusé d'envoi : positionne le bon drapeau ; seuil inconnu ou autre tenant refusés")
    void acknowledge() {
        AnnualReport r = report(10, AnnualReportStatus.PENDING);
        UUID id = UUID.randomUUID();
        when(repo.findById(id)).thenReturn(Optional.of(r));

        service.markReminderSent(id, "J-30");
        assertThat(r.isReminderSent30()).isTrue();
        assertThatThrownBy(() -> service.markReminderSent(id, "J-99")).isInstanceOf(EthicsException.class);

        r.setTenantId(UUID.randomUUID());
        assertThatThrownBy(() -> service.markReminderSent(id, "J-30")).isNotNull();
    }
}
