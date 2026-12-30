package be.clinitrak.ctc.controller;

import be.clinitrak.ctc.config.SecurityConfig;
import be.clinitrak.ctc.exception.GlobalExceptionHandler;
import be.clinitrak.ctc.security.JwtAuthenticationFilter;
import be.clinitrak.ctc.security.JwtService;
import be.clinitrak.ctc.service.CTCDashboardService;
import be.clinitrak.ctc.service.QualityEventService;
import be.clinitrak.ctc.service.SponsorStudyExportService;
import be.clinitrak.ctc.service.SponsorStudyService;
import be.clinitrak.ctc.service.StudyTimelineService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Test MVC de l'endpoint d'export Excel des dossiers CTC (droits et en-têtes). */
@WebMvcTest(CTCDashboardController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
@DisplayName("Export Excel des dossiers CTC — Tests MVC")
class SponsorStudyExportControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private org.springframework.cache.CacheManager cacheManager;

    @MockitoBean(name = "auditorProvider")
    private org.springframework.data.domain.AuditorAware<?> auditorProvider;

    @MockitoBean
    private org.springframework.data.jpa.mapping.JpaMetamodelMappingContext jpaMappingContext;

    @MockitoBean
    private be.clinitrak.ctc.tenant.TenantResolver tenantResolver;

    @MockitoBean
    private CTCDashboardService dashboardService;
    @MockitoBean
    private SponsorStudyService sponsorStudyService;
    @MockitoBean
    private SponsorStudyExportService exportService;
    @MockitoBean
    private QualityEventService qualityEventService;
    @MockitoBean
    private StudyTimelineService studyTimelineService;
    @MockitoBean
    private JwtService jwtService;
    @MockitoBean
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    /** Les filtres JWT mockés doivent laisser passer la requête dans la chaîne. */
    @BeforeEach
    void passThroughMockedFilters() throws Exception {
        org.mockito.Mockito.doAnswer(inv -> {
            ((jakarta.servlet.FilterChain) inv.getArgument(2)).doFilter(inv.getArgument(0), inv.getArgument(1));
            return null;
        }).when(jwtAuthenticationFilter).doFilter(any(), any(), any());
    }

    @Test
    @WithMockUser(roles = "CTC_MANAGER")
    void export_returnsXlsx() throws Exception {
        when(exportService.export(any())).thenReturn(new byte[] {1, 2, 3});

        mockMvc.perform(get("/api/v1/ctc/sponsor-studies/export"))
            .andExpect(status().isOk())
            .andExpect(header().string("Content-Type",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
            .andExpect(header().string("Content-Disposition", "attachment; filename=\"dossiers-ctc.xlsx\""));
    }

    @Test
    @WithMockUser(roles = "CE_SECRETARY")
    void export_isForbiddenForOtherRoles() throws Exception {
        mockMvc.perform(get("/api/v1/ctc/sponsor-studies/export")).andExpect(status().isForbidden());
    }
}
