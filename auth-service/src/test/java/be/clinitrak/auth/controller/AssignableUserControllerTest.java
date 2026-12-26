package be.clinitrak.auth.controller;

import be.clinitrak.auth.config.SecurityConfig;
import be.clinitrak.auth.domain.entity.Role;
import be.clinitrak.auth.domain.entity.User;
import be.clinitrak.auth.domain.repository.UserRepository;
import be.clinitrak.auth.exception.GlobalExceptionHandler;
import be.clinitrak.auth.security.JwtAuthenticationFilter;
import be.clinitrak.auth.security.UserDetailsServiceImpl;
import be.clinitrak.auth.service.AssignableUserService;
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
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AssignableUserController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class, AssignableUserService.class})
@DisplayName("GET /api/v1/users/assignable — rôles, tenant, champs minimaux")
class AssignableUserControllerTest {

    private static final UUID TENANT = UUID.fromString("00000000-0000-0000-0000-000000000001");

    @Autowired MockMvc mockMvc;

    @MockitoBean UserRepository users;
    @MockitoBean(name = "auditorProvider") org.springframework.data.domain.AuditorAware<?> auditorProvider;
    @MockitoBean org.springframework.data.jpa.mapping.JpaMetamodelMappingContext jpaMappingContext;
    @MockitoBean JwtAuthenticationFilter jwtAuthenticationFilter;
    @MockitoBean TenantFilter tenantFilter;
    @MockitoBean UserDetailsServiceImpl userDetailsService;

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

    private static User user(String first, String last, String... roles) {
        User u = User.builder().email("secret@h.be").passwordHash("HASH").firstName(first).lastName(last).tenantId(TENANT).build();
        u.setId(UUID.randomUUID());
        Set<Role> rs = new java.util.HashSet<>();
        for (String r : roles) {
            Role role = new Role();
            role.setName(r);
            rs.add(role);
        }
        u.setRoles(rs);
        return u;
    }

    @Test
    @WithMockUser(roles = "CTC_COORDINATOR")
    @DisplayName("coordinateur : liste du tenant du jeton, champs id/displayName/role uniquement")
    void coordinatorSeesTenantUsers() throws Exception {
        when(users.findActiveByTenant(eq(TENANT), isNull(), any())).thenReturn(List.of(user("Elise", "Secretariat", "ROLE_CE_SECRETARY")));

        mockMvc.perform(get("/api/v1/users/assignable"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].displayName").value("Elise Secretariat"))
            .andExpect(jsonPath("$[0].role").value("ROLE_CE_SECRETARY"))
            .andExpect(jsonPath("$[0].id").exists())
            .andExpect(jsonPath("$[0].email").doesNotExist())
            .andExpect(jsonPath("$[0].passwordHash").doesNotExist())
            .andExpect(jsonPath("$[0].length()").value(3));
    }

    @Test
    @WithMockUser(roles = "CTC_MANAGER")
    @DisplayName("filtre ?role= accepté avec ou sans préfixe ; le tenant vient du contexte, jamais de la requête")
    void roleFilterAndTenantIsolation() throws Exception {
        UUID otherTenant = UUID.randomUUID();
        when(users.findActiveByTenant(eq(TENANT), eq("ROLE_CTC_COORDINATOR"), any()))
            .thenReturn(List.of(user("Coralie", "Terrain", "ROLE_CTC_COORDINATOR", "ROLE_CE_SECRETARY")));

        mockMvc.perform(get("/api/v1/users/assignable").param("role", "ctc_coordinator").param("tenantId", otherTenant.toString()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].role").value("ROLE_CTC_COORDINATOR"));

        verify(users).findActiveByTenant(eq(TENANT), eq("ROLE_CTC_COORDINATOR"), any());
        Mockito.verifyNoMoreInteractions(users);
    }

    @Test
    @WithMockUser(roles = "CE_SECRETARY")
    @DisplayName("secrétaire CE : 403, aucune lecture")
    void secretaryForbidden() throws Exception {
        mockMvc.perform(get("/api/v1/users/assignable")).andExpect(status().isForbidden());
        verifyNoInteractions(users);
    }

    @Test
    @DisplayName("sans authentification : refusé")
    void unauthenticated() throws Exception {
        mockMvc.perform(get("/api/v1/users/assignable")).andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(roles = "SUPER_ADMIN")
    @DisplayName("tenant non résolu : 403")
    void noTenant() throws Exception {
        TenantContext.clear();
        mockMvc.perform(get("/api/v1/users/assignable")).andExpect(status().isForbidden());
        verifyNoInteractions(users);
    }
}
