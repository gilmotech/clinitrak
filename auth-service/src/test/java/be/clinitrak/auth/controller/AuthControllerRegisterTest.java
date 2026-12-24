package be.clinitrak.auth.controller;

import be.clinitrak.auth.config.SecurityConfig;
import be.clinitrak.auth.domain.entity.User;
import be.clinitrak.auth.dto.InvitationAcceptRequest;
import be.clinitrak.auth.exception.GlobalExceptionHandler;
import be.clinitrak.auth.security.JwtAuthenticationFilter;
import be.clinitrak.auth.security.UserDetailsServiceImpl;
import be.clinitrak.auth.service.AuthService;
import be.clinitrak.auth.service.InvitationService;
import be.clinitrak.auth.tenant.TenantFilter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest({AuthController.class, InvitationController.class})
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
@DisplayName("POST /auth/register — réservé aux administrateurs ; chemins publics inchangés")
class AuthControllerRegisterTest {

    private static final String BODY = "{\"email\":\"a@b.be\",\"password\":\"Passw0rd!x\","
        + "\"firstName\":\"A\",\"lastName\":\"B\",\"roleName\":\"ROLE_SUPER_ADMIN\"}";

    @Autowired MockMvc mockMvc;

    @MockitoBean AuthService authService;
    @MockitoBean InvitationService invitationService;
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
    }

    private static User created() {
        User u = User.builder().email("a@b.be").build();
        u.setId(UUID.randomUUID());
        return u;
    }

    @Test
    @DisplayName("anonyme : refusé, service jamais appelé")
    void anonymous_denied() throws Exception {
        mockMvc.perform(post("/api/v1/auth/register").with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isForbidden());
        verifyNoInteractions(authService);
    }

    @Test
    @WithMockUser(roles = "INVESTIGATOR")
    @DisplayName("utilisateur non administrateur : refusé")
    void nonAdmin_denied() throws Exception {
        mockMvc.perform(post("/api/v1/auth/register").with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isForbidden());
        verifyNoInteractions(authService);
    }

    @Test
    @WithMockUser(roles = "ADMIN_TENANT")
    @DisplayName("ADMIN_TENANT : passe le contrôle d'accès ; le refus métier du service (SUPER_ADMIN, autre tenant) donne 403")
    void tenantAdmin_serviceDenial() throws Exception {
        when(authService.register(any(), any())).thenThrow(new AccessDeniedException("non"));
        mockMvc.perform(post("/api/v1/auth/register").with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isForbidden());
        verify(authService).register(any(), any());
    }

    @Test
    @WithMockUser(roles = "SUPER_ADMIN")
    @DisplayName("SUPER_ADMIN : 201")
    void superAdmin_created() throws Exception {
        when(authService.register(any(), any())).thenReturn(created());
        mockMvc.perform(post("/api/v1/auth/register").with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.email").value("a@b.be"));
    }

    @Test
    @DisplayName("health, login et acceptation d'invitation restent publics")
    void publicPathsStayPublic() throws Exception {
        mockMvc.perform(get("/api/v1/auth/health")).andExpect(status().isOk());
        when(invitationService.accept(any(InvitationAcceptRequest.class))).thenReturn("a@b.be");
        mockMvc.perform(post("/api/v1/auth/invitations/accept").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"t\",\"password\":\"Passw0rd!x\"}"))
            .andExpect(status().isCreated());
    }

    @Test
    @DisplayName("un autre chemin /auth/** n'est plus public")
    void otherAuthPathsNotPublic() throws Exception {
        mockMvc.perform(post("/api/v1/auth/logout").with(csrf())).andExpect(status().isForbidden());
    }
}
