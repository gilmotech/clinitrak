package be.clinitrak.auth.controller;

import be.clinitrak.auth.config.SecurityConfig;
import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.exception.GlobalExceptionHandler;
import be.clinitrak.auth.security.JwtAuthenticationFilter;
import be.clinitrak.auth.security.UserDetailsServiceImpl;
import be.clinitrak.auth.service.TenantLinksService;
import be.clinitrak.auth.tenant.TenantContext;
import be.clinitrak.auth.tenant.TenantFilter;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(TenantLinksController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class, TenantLinksService.class})
@DisplayName("/api/v1/tenant/links — droits, validation du lien, isolation par tenant")
class TenantLinksControllerTest {

    private static final UUID TENANT = UUID.randomUUID();
    private static final UUID OTHER = UUID.randomUUID();

    @Autowired MockMvc mockMvc;

    @MockitoBean TenantRepository tenants;
    @MockitoBean(name = "auditorProvider") org.springframework.data.domain.AuditorAware<?> auditorProvider;
    @MockitoBean org.springframework.data.jpa.mapping.JpaMetamodelMappingContext jpaMappingContext;
    @MockitoBean JwtAuthenticationFilter jwtAuthenticationFilter;
    @MockitoBean TenantFilter tenantFilter;
    @MockitoBean UserDetailsServiceImpl userDetailsService;

    Tenant mine = new Tenant();
    Tenant other = new Tenant();

    @BeforeEach
    void setUp() throws Exception {
        for (jakarta.servlet.Filter f : new jakarta.servlet.Filter[] {jwtAuthenticationFilter, tenantFilter}) {
            Mockito.doAnswer(inv -> {
                ((jakarta.servlet.FilterChain) inv.getArgument(2)).doFilter(inv.getArgument(0), inv.getArgument(1));
                return null;
            }).when(f).doFilter(any(), any(), any());
        }
        TenantContext.setTenantId(TENANT.toString());
        mine.setSettings("{\"secretSetting\":\"x\"}");
        other.setSettings("{\"dataCollectUrl\":\"https://autre.example\"}");
        when(tenants.findById(TENANT)).thenReturn(Optional.of(mine));
        when(tenants.findById(OTHER)).thenReturn(Optional.of(other));
        when(tenants.save(any())).thenAnswer(i -> i.getArgument(0));
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private void putLinks(String body, int expected) throws Exception {
        mockMvc.perform(put("/api/v1/tenant/links").contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().is(expected));
    }

    @Test
    @WithMockUser(roles = "CE_SECRETARY")
    @DisplayName("lecture ouverte à tout utilisateur connecté : lien nul par défaut, jamais d'autre réglage du tenant")
    void readByAnyUser() throws Exception {
        mockMvc.perform(get("/api/v1/tenant/links")).andExpect(status().isOk())
            .andExpect(jsonPath("$.dataCollectUrl").value((Object) null))
            .andExpect(jsonPath("$.secretSetting").doesNotExist());
    }

    @Test
    @DisplayName("sans authentification : refusé")
    void unauthenticated() throws Exception {
        mockMvc.perform(get("/api/v1/tenant/links")).andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(roles = "CTC_MANAGER")
    @DisplayName("écriture réservée à ADMIN_TENANT et SUPER_ADMIN : 403 pour les autres, rien n'est enregistré")
    void writeForbidden() throws Exception {
        putLinks("{\"dataCollectUrl\":\"https://dc.example\"}", 403);
        verify(tenants, never()).save(any());
    }

    @Test
    @WithMockUser(roles = "ADMIN_TENANT")
    @DisplayName("l'administrateur enregistre un lien https ; les autres clés des réglages sont conservées ; vider supprime le lien")
    void adminWritesAndClears() throws Exception {
        mockMvc.perform(put("/api/v1/tenant/links").contentType(MediaType.APPLICATION_JSON)
                .content("{\"dataCollectUrl\":\" https://datacollect.hopital.be/app \"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.dataCollectUrl").value("https://datacollect.hopital.be/app"));
        assertThat(mine.getSettings()).contains("secretSetting").contains("https://datacollect.hopital.be/app");
        mockMvc.perform(get("/api/v1/tenant/links")).andExpect(jsonPath("$.dataCollectUrl").value("https://datacollect.hopital.be/app"));

        putLinks("{\"dataCollectUrl\":\"\"}", 200);
        assertThat(mine.getSettings()).contains("secretSetting").doesNotContain("dataCollectUrl");
        putLinks("{\"dataCollectUrl\":null}", 200);
        putLinks("{}", 200);
    }

    @Test
    @WithMockUser(roles = "SUPER_ADMIN")
    @DisplayName("http accepté seulement vers localhost ; javascript:, data:, ftp, adresses relatives, identifiants et espaces refusés (400)")
    void schemeValidation() throws Exception {
        putLinks("{\"dataCollectUrl\":\"http://localhost:8080/dc\"}", 200);
        putLinks("{\"dataCollectUrl\":\"http://127.0.0.1:3000\"}", 200);
        for (String bad : new String[]{"http://dc.example", "javascript:alert(1)", "data:text/html,x", "ftp://dc.example", "//dc.example",
            "/relatif", "dc.example", "https://user:pw@dc.example", "https://dc .example", "https://", "https://dc.example/\\u0000"}) {
            putLinks("{\"dataCollectUrl\":\"" + bad.replace("\\", "\\\\") + "\"}", 400);
        }
        putLinks("{\"dataCollectUrl\":\"https://dc.example/" + "a".repeat(500) + "\"}", 400);
    }

    @Test
    @WithMockUser(roles = "ADMIN_TENANT")
    @DisplayName("isolation : on lit et écrit uniquement le tenant du contexte ; un autre tenant n'est pas touché")
    void tenantIsolation() throws Exception {
        putLinks("{\"dataCollectUrl\":\"https://dc.example\"}", 200);
        assertThat(other.getSettings()).contains("https://autre.example").doesNotContain("dc.example");
        TenantContext.setTenantId(OTHER.toString());
        mockMvc.perform(get("/api/v1/tenant/links")).andExpect(jsonPath("$.dataCollectUrl").value("https://autre.example"));
        verify(tenants, never()).findById(UUID.randomUUID());
    }

    @Test
    @WithMockUser(roles = "ADMIN_TENANT")
    @DisplayName("tenant non résolu : 403")
    void noTenant() throws Exception {
        TenantContext.clear();
        mockMvc.perform(get("/api/v1/tenant/links")).andExpect(status().isForbidden());
    }
}
