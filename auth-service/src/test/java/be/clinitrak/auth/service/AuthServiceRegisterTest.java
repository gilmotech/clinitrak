package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.Role;
import be.clinitrak.auth.domain.entity.User;
import be.clinitrak.auth.domain.repository.*;
import be.clinitrak.auth.dto.RegisterRequest;
import be.clinitrak.auth.security.JwtService;
import be.clinitrak.auth.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DisplayName("AuthService.register — autorisation")
class AuthServiceRegisterTest {

    private static final UUID TENANT = UUID.randomUUID();

    private UserRepository users;
    private RoleRepository roles;
    private AuthService service;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        roles = mock(RoleRepository.class);
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        when(encoder.encode(any())).thenReturn("hash");
        when(users.save(any(User.class))).thenAnswer(i -> i.getArgument(0));
        when(roles.findByNameAndTenantId(any(), any())).thenAnswer(i ->
            Optional.of(Role.builder().name(i.getArgument(0)).build()));
        service = new AuthService(mock(AuthenticationManager.class), users, mock(TenantRepository.class), roles,
            mock(RefreshTokenRepository.class), mock(JwtService.class), encoder,
            mock(ModuleEntitlementService.class), mock(be.clinitrak.auth.license.LicenseService.class));
        TenantContext.setTenantId(TENANT.toString());
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private static Authentication caller(String role, UUID tenant) {
        return new UsernamePasswordAuthenticationToken("admin@x.be:" + tenant, null,
            java.util.List.of(new SimpleGrantedAuthority(role)));
    }

    private static RegisterRequest req(String role) {
        return new RegisterRequest("new@x.be", "Passw0rd!x", "A", "B", role);
    }

    @Test
    @DisplayName("sans authentification : refusé")
    void anonymous() {
        assertThatThrownBy(() -> service.register(req("ROLE_CTC_CRA"), null))
            .isInstanceOf(AccessDeniedException.class);
        verify(users, never()).save(any());
    }

    @Test
    @DisplayName("rôle non administrateur : refusé")
    void notAdmin() {
        assertThatThrownBy(() -> service.register(req("ROLE_CTC_CRA"), caller("ROLE_INVESTIGATOR", TENANT)))
            .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @DisplayName("ADMIN_TENANT sur un autre tenant : refusé")
    void tenantAdminOtherTenant() {
        assertThatThrownBy(() -> service.register(req("ROLE_CTC_CRA"), caller("ROLE_ADMIN_TENANT", UUID.randomUUID())))
            .isInstanceOf(AccessDeniedException.class);
        verify(users, never()).save(any());
    }

    @Test
    @DisplayName("ADMIN_TENANT ne peut pas accorder SUPER_ADMIN")
    void tenantAdminCannotGrantSuperAdmin() {
        assertThatThrownBy(() -> service.register(req("ROLE_SUPER_ADMIN"), caller("ROLE_ADMIN_TENANT", TENANT)))
            .isInstanceOf(AccessDeniedException.class);
        verify(users, never()).save(any());
    }

    @Test
    @DisplayName("ADMIN_TENANT peut créer un rôle ordinaire dans son tenant")
    void tenantAdminOwnTenant() {
        User u = service.register(req("ROLE_CTC_CRA"), caller("ROLE_ADMIN_TENANT", TENANT));
        assertThat(u.getTenantId()).isEqualTo(TENANT);
        assertThat(u.getRoles()).extracting(Role::getName).containsExactly("ROLE_CTC_CRA");
    }

    @Test
    @DisplayName("SUPER_ADMIN peut accorder SUPER_ADMIN")
    void superAdminCanGrantSuperAdmin() {
        User u = service.register(req("ROLE_SUPER_ADMIN"), caller("ROLE_SUPER_ADMIN", UUID.randomUUID()));
        assertThat(u.getRoles()).extracting(Role::getName).containsExactly("ROLE_SUPER_ADMIN");
    }
}
