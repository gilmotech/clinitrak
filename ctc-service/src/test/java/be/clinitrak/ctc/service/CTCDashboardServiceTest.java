package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.repository.*;
import be.clinitrak.ctc.dto.CTCDashboardResponse;
import be.clinitrak.ctc.mapper.CtcMapper;
import be.clinitrak.ctc.module.ModuleContext;
import be.clinitrak.ctc.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Le tableau de bord n'agrège que les sous-modules souscrits (le gateway ne filtre que par chemin). */
class CTCDashboardServiceTest {

    private final TrialDeskRequestRepository desk = mock(TrialDeskRequestRepository.class);
    private final MonitoringVisitRepository visits = mock(MonitoringVisitRepository.class);
    private final FinancialContractRepository contracts = mock(FinancialContractRepository.class);
    private final StatisticsRequestRepository stats = mock(StatisticsRequestRepository.class);
    private final SponsorCUSLStudyRepository sponsor = mock(SponsorCUSLStudyRepository.class);
    private final QualityEventRepository quality = mock(QualityEventRepository.class);
    private final CtcMapper mapper = mock(CtcMapper.class);
    private final CTCDashboardService service =
        new CTCDashboardService(desk, visits, contracts, stats, sponsor, quality, mapper);

    @BeforeEach
    void setUp() {
        TenantContext.setTenantId("t1");
        when(desk.findByTenantIdAndDeletedFalse(any())).thenReturn(List.of());
        when(sponsor.findByTenantIdAndDeletedFalse(any())).thenReturn(List.of());
        when(visits.findByTenantIdAndStatusAndDeletedFalse(any(), any())).thenReturn(List.of());
        when(quality.findByTenantIdAndStatusAndDeletedFalse(any(), any())).thenReturn(List.of());
        when(quality.findByTenantIdAndDeletedFalse(any())).thenReturn(List.of());
        when(contracts.findByTenantIdAndDeletedFalse(any())).thenReturn(List.of());
        when(stats.findByTenantIdAndDeletedFalse(any())).thenReturn(List.of());
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
        ModuleContext.clear();
    }

    @Test
    void doesNotQueryUnlicensedSubModules() {
        ModuleContext.set(Set.of("CTC", "CTC_QUALITY"));

        CTCDashboardResponse r = service.getDashboard();

        verify(quality, atLeastOnce()).findByTenantIdAndStatusAndDeletedFalse(any(), any());
        verifyNoInteractions(desk, visits, contracts, stats);
        assertThat(r.totalDeskRequests()).isZero();
        assertThat(r.recentRequests()).isEmpty();
        verify(sponsor).findByTenantIdAndDeletedFalse("t1");
    }

    @Test
    void absentModuleClaimMeansNoSubModuleData() {
        service.getDashboard();
        verifyNoInteractions(desk, visits, contracts, stats, quality);
    }

    @Test
    void allSubModulesLicensedQueriesEverything() {
        ModuleContext.set(Set.of("CTC", "CTC_TRIALDESK", "CTC_MONITORING", "CTC_QUALITY", "CTC_FINANCE", "CTC_STATISTICS"));
        service.getDashboard();
        verify(desk).findByTenantIdAndDeletedFalse("t1");
        verify(visits).findByTenantIdAndStatusAndDeletedFalse(eq("t1"), any());
        verify(contracts).findByTenantIdAndDeletedFalse("t1");
        verify(stats).findByTenantIdAndDeletedFalse("t1");
    }
}
