package be.clinitrak.auth.controller;

import be.clinitrak.auth.config.SecurityConfig;
import be.clinitrak.auth.dto.ModuleResponse;
import be.clinitrak.auth.dto.TenantModuleResponse;
import be.clinitrak.auth.exception.GlobalExceptionHandler;
import be.clinitrak.auth.exception.InvalidRequestException;
import be.clinitrak.auth.exception.ResourceNotFoundException;
import be.clinitrak.auth.security.JwtAuthenticationFilter;
import be.clinitrak.auth.security.UserDetailsServiceImpl;
import be.clinitrak.auth.service.ModuleEntitlementService;
import be.clinitrak.auth.tenant.TenantContext;
import be.clinitrak.auth.tenant.TenantFilter;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentMatchers;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ModuleController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
@DisplayName("ModuleController — tests MVC")
class ModuleControllerTest {

    private static final UUID TENANT = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final String BODY = "{\"active\":true,\"startDate\":\"2026-01-01\",\"endDate\":null}";

    @Autowired MockMvc mockMvc;

    @MockitoBean ModuleEntitlementService service;
    @MockitoBean(name = "auditorProvider") org.springframework.data.domain.AuditorAware<?> auditorProvider;
    @MockitoBean org.springframework.data.jpa.mapping.JpaMetamodelMappingContext jpaMappingContext;
    @MockitoBean JwtAuthenticationFilter jwtAuthenticationFilter;
    @MockitoBean TenantFilter tenantFilter;
    @MockitoBean UserDetailsServiceImpl userDetailsService;

    /** Les filtres mockés laissent passer la requête dans la chaîne. */
    @BeforeEach
    void passThrough() throws Exception {
        for (jakarta.servlet.Filter f : new jakarta.servlet.Filter[] {jwtAuthenticationFilter, tenantFilter}) {
            Mockito.doAnswer(inv -> {
                ((jakarta.servlet.FilterChain) inv.getArgument(2)).doFilter(inv.getArgument(0), inv.getArgument(1));
                return null;
            }).when(f).doFilter(any(), any(), any());
        }
        TenantContext.setTenantId(TENANT.toString());
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private static TenantModuleResponse row(String code, boolean effective) {
        return new TenantModuleResponse(code, code, effective, effective, LocalDate.of(2026, 1, 1), null, null);
    }

    @Test
    @DisplayName("GET /modules — refusé sans authentification (SecurityConfig actuel : 403, pas d'entry point 401)")
    void catalog_unauthenticated() throws Exception {
        mockMvc.perform(get("/api/v1/modules")).andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser
    @DisplayName("GET /modules — catalogue")
    void catalog_ok() throws Exception {
        when(service.getCatalog()).thenReturn(List.of(new ModuleResponse("ETHICS", "Éthique", "d", null, true)));
        mockMvc.perform(get("/api/v1/modules"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].code").value("ETHICS"))
            .andExpect(jsonPath("$[0].parentCode").doesNotExist());
    }

    @Test
    @WithMockUser
    @DisplayName("GET /modules/me — modules effectifs du tenant courant")
    void mine_usesTenantContext() throws Exception {
        when(service.getEffectiveModules(TENANT)).thenReturn(List.of(row("CTC", true)));
        mockMvc.perform(get("/api/v1/modules/me"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].moduleCode").value("CTC"))
            .andExpect(jsonPath("$[0].effective").value(true));
    }

    @Test
    @WithMockUser
    @DisplayName("GET /modules/me — 403 si tenant non résolu")
    void mine_noTenant() throws Exception {
        TenantContext.clear();
        mockMvc.perform(get("/api/v1/modules/me")).andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser
    @DisplayName("GET /tenants/{id}/modules — autorisé pour le tenant concerné")
    void tenantModules_ownTenant() throws Exception {
        when(service.getTenantModules(TENANT)).thenReturn(List.of(row("CTC", true)));
        mockMvc.perform(get("/api/v1/tenants/{id}/modules", TENANT)).andExpect(status().isOk());
    }

    @Test
    @WithMockUser
    @DisplayName("GET /tenants/{id}/modules — 403 pour un autre tenant")
    void tenantModules_otherTenant() throws Exception {
        mockMvc.perform(get("/api/v1/tenants/{id}/modules", UUID.randomUUID())).andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser(roles = "SUPER_ADMIN")
    @DisplayName("GET /tenants/{id}/modules — SUPER_ADMIN peut lire n'importe quel tenant")
    void tenantModules_superAdmin() throws Exception {
        UUID other = UUID.randomUUID();
        when(service.getTenantModules(other)).thenReturn(List.of());
        mockMvc.perform(get("/api/v1/tenants/{id}/modules", other)).andExpect(status().isOk());
    }

    @Test
    @WithMockUser(roles = "SUPER_ADMIN")
    @DisplayName("PUT /tenants/{id}/modules/{code} — SUPER_ADMIN : 200, code normalisé en majuscules")
    void put_superAdmin() throws Exception {
        when(service.setEntitlement(eq(TENANT), eq("CTC"), any())).thenReturn(row("CTC", true));
        mockMvc.perform(put("/api/v1/tenants/{id}/modules/{code}", TENANT, "ctc").with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.moduleCode").value("CTC"));
        verify(service).setEntitlement(eq(TENANT), eq("CTC"), ArgumentMatchers.argThat(r -> r.active()
            && LocalDate.of(2026, 1, 1).equals(r.startDate())));
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    @DisplayName("PUT — 403 pour un non SUPER_ADMIN")
    void put_forbidden() throws Exception {
        mockMvc.perform(put("/api/v1/tenants/{id}/modules/CTC", TENANT).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser(roles = "SUPER_ADMIN")
    @DisplayName("PUT — 400 si 'active' absent (validation)")
    void put_validation() throws Exception {
        mockMvc.perform(put("/api/v1/tenants/{id}/modules/CTC", TENANT).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.fieldErrors.active").exists());
    }

    @Test
    @WithMockUser(roles = "SUPER_ADMIN")
    @DisplayName("PUT — 404 module/tenant inconnu, 400 requête invalide (ProblemDetail)")
    void put_errors() throws Exception {
        when(service.setEntitlement(eq(TENANT), eq("NOPE"), any())).thenThrow(new ResourceNotFoundException("Module inconnu : NOPE"));
        when(service.setEntitlement(eq(TENANT), eq("CTC"), any())).thenThrow(new InvalidRequestException("dates"));
        mockMvc.perform(put("/api/v1/tenants/{id}/modules/NOPE", TENANT).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.title").value("Ressource introuvable"));
        mockMvc.perform(put("/api/v1/tenants/{id}/modules/CTC", TENANT).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isBadRequest());
    }
}
