package be.clinitrak.study.controller;

import be.clinitrak.study.config.SecurityConfig;
import be.clinitrak.study.domain.enums.ContactType;
import be.clinitrak.study.domain.enums.SponsorType;
import be.clinitrak.study.domain.enums.StudyType;
import be.clinitrak.study.dto.ContactRequest;
import be.clinitrak.study.dto.StudyCreateRequest;
import be.clinitrak.study.dto.StudyUpdateRequest;
import be.clinitrak.study.exception.GlobalExceptionHandler;
import be.clinitrak.study.security.JwtAuthenticationFilter;
import be.clinitrak.study.security.JwtService;
import be.clinitrak.study.service.StudyService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

/**
 * Vérifie, sans base de données, que le responsable CTC ({@code ROLE_CTC_MANAGER}) peut
 * créer, modifier et soumettre une étude (ainsi que gérer contacts et soumissions), comme
 * {@code ROLE_CTC_PM}, et qu'un rôle non listé reste refusé (403).
 */
@WebMvcTest(StudyController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
@DisplayName("StudyController — accès du responsable CTC")
class StudyControllerCtcManagerAccessTest {

    private static final UUID ID = UUID.fromString("550e8400-e29b-41d4-a716-446655440000");
    private static final tools.jackson.databind.ObjectMapper MAPPER =
        tools.jackson.databind.json.JsonMapper.builder().build();
    private static final String CREATE_BODY = MAPPER.writeValueAsString(new StudyCreateRequest(
        "Etude", "ET", StudyType.INTERVENTIONAL, SponsorType.ACADEMIC, "CUSL",
        null, null, null, null, null, 50, false, null, null, null, null, null));
    private static final String UPDATE_BODY = MAPPER.writeValueAsString(new StudyUpdateRequest(
        "Etude", "ET", StudyType.INTERVENTIONAL, SponsorType.ACADEMIC, "CUSL",
        null, null, null, null, null, 50, false, null, null, null, null, null));
    private static final String STATUS_BODY = "{\"status\":\"SUBMITTED\",\"statusDate\":\"2026-05-01\"}";
    private static final String CONTACT_BODY = MAPPER.writeValueAsString(
        new ContactRequest(ContactType.INVESTIGATOR, "A", "B", null, null, null, false));
    private static final String SUBMISSION_BODY =
        "{\"submissionType\":\"INITIAL\",\"submissionDate\":\"2026-05-01\"}";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "auditorProvider")
    private org.springframework.data.domain.AuditorAware<?> auditorProvider;
    @MockitoBean
    private org.springframework.data.jpa.mapping.JpaMetamodelMappingContext jpaMappingContext;
    @MockitoBean
    private be.clinitrak.study.tenant.TenantResolver tenantResolver;
    @MockitoBean
    private StudyService studyService;
    @MockitoBean
    private be.clinitrak.study.service.StudyExportService studyExportService;
    @MockitoBean
    private JwtService jwtService;
    @MockitoBean
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    @BeforeEach
    void passThroughMockedFilters() throws Exception {
        org.mockito.Mockito.doAnswer(inv -> {
            ((jakarta.servlet.FilterChain) inv.getArgument(2)).doFilter(inv.getArgument(0), inv.getArgument(1));
            return null;
        }).when(jwtAuthenticationFilter).doFilter(org.mockito.ArgumentMatchers.any(),
            org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any());
    }

    /** Un cas : méthode, chemin, corps JSON (nul si aucun). */
    record Endpoint(HttpMethod method, String path, String body) {
        @Override
        public String toString() {
            return method + " " + path;
        }
    }

    static List<Endpoint> endpoints() {
        return List.of(
            new Endpoint(HttpMethod.POST, "/api/v1/studies", CREATE_BODY),
            new Endpoint(HttpMethod.PUT, "/api/v1/studies/" + ID, UPDATE_BODY),
            new Endpoint(HttpMethod.PATCH, "/api/v1/studies/" + ID + "/status", STATUS_BODY),
            new Endpoint(HttpMethod.POST, "/api/v1/studies/" + ID + "/statuses", STATUS_BODY),
            new Endpoint(HttpMethod.POST, "/api/v1/studies/" + ID + "/contacts", CONTACT_BODY),
            new Endpoint(HttpMethod.DELETE, "/api/v1/studies/" + ID + "/contacts/" + UUID.randomUUID(), null),
            new Endpoint(HttpMethod.POST, "/api/v1/studies/" + ID + "/submissions", SUBMISSION_BODY));
    }

    private int call(Endpoint e, String role) throws Exception {
        MockHttpServletRequestBuilder b = request(e.method(), e.path()).with(csrf()).with(user("u").roles(role));
        if (e.body() != null) {
            b.contentType(MediaType.APPLICATION_JSON).content(e.body());
        }
        return mockMvc.perform(b).andReturn().getResponse().getStatus();
    }

    @ParameterizedTest(name = "{0} accepté pour CTC_MANAGER")
    @MethodSource("endpoints")
    @DisplayName("CTC_MANAGER n'est pas refusé")
    void ctcManagerIsAllowed(Endpoint e) throws Exception {
        assertThat(call(e, "CTC_MANAGER")).isIn(200, 201, 204);
    }

    @ParameterizedTest(name = "{0} refusé pour PHARMACIST")
    @MethodSource("endpoints")
    @DisplayName("Un rôle non listé reste refusé")
    void unlistedRoleIsForbidden(Endpoint e) throws Exception {
        assertThat(call(e, "PHARMACIST")).isEqualTo(403);
    }

    @ParameterizedTest(name = "{0} toujours accepté pour CTC_PM")
    @MethodSource("endpoints")
    @DisplayName("CTC_PM conserve ses droits")
    void ctcPmKeepsAccess(Endpoint e) throws Exception {
        assertThat(call(e, "CTC_PM")).isIn(200, 201, 204);
    }

    @org.junit.jupiter.api.Test
    @DisplayName("CTC_MANAGER ne peut pas supprimer une étude (comme CTC_PM)")
    void ctcManagerCannotDeleteStudy() throws Exception {
        assertThat(call(new Endpoint(HttpMethod.DELETE, "/api/v1/studies/" + ID, null), "CTC_MANAGER")).isEqualTo(403);
    }
}
