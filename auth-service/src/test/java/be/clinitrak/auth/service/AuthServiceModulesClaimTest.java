package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.RefreshToken;
import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.entity.User;
import be.clinitrak.auth.domain.repository.*;
import be.clinitrak.auth.dto.LoginResponse;
import be.clinitrak.auth.dto.RefreshTokenRequest;
import be.clinitrak.auth.security.JwtService;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DisplayName("AuthService — claim modules recalculée au refresh")
class AuthServiceModulesClaimTest {

    @Test
    void refreshRecomputesModules() {
        JwtService jwt = new JwtService(Base64.getEncoder()
            .encodeToString("0123456789abcdef0123456789abcdef0123456789abcdef".getBytes()), 900_000);
        UUID tenantId = UUID.randomUUID();
        Tenant tenant = Tenant.builder().slug("saintluc").name("x").build();
        tenant.setId(tenantId);
        User user = User.builder().email("a@b.be").tenantId(tenantId).roles(Set.of()).enabled(true).build();
        user.setId(UUID.randomUUID());
        RefreshToken stored = RefreshToken.builder().token("t").user(user).tenantId(tenantId)
            .expiresAt(Instant.now().plusSeconds(600)).build();

        RefreshTokenRepository rtRepo = mock(RefreshTokenRepository.class);
        when(rtRepo.findByToken("t")).thenReturn(Optional.of(stored));
        TenantRepository tenantRepo = mock(TenantRepository.class);
        when(tenantRepo.findById(tenantId)).thenReturn(Optional.of(tenant));
        ModuleEntitlementService modules = mock(ModuleEntitlementService.class);
        when(modules.getActiveModuleCodes(tenantId)).thenReturn(List.of("CTC", "ETHICS"));

        AuthService service = new AuthService(mock(AuthenticationManager.class), mock(UserRepository.class),
            tenantRepo, mock(RoleRepository.class), rtRepo, jwt, mock(PasswordEncoder.class), modules,
            mock(be.clinitrak.auth.license.LicenseService.class));
        HttpServletRequest http = mock(HttpServletRequest.class);

        LoginResponse res = service.refresh(new RefreshTokenRequest("t"), http);
        assertThat(jwt.extractModules(res.accessToken())).containsExactly("CTC", "ETHICS");

        // Un module retiré entre-temps disparaît au refresh suivant
        stored.setRevoked(false);
        when(modules.getActiveModuleCodes(tenantId)).thenReturn(List.of("CTC"));
        assertThat(jwt.extractModules(service.refresh(new RefreshTokenRequest("t"), http).accessToken()))
            .containsExactly("CTC");
    }
}
