package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.RefreshToken;
import be.clinitrak.auth.domain.entity.User;
import be.clinitrak.auth.domain.repository.RefreshTokenRepository;
import be.clinitrak.auth.domain.repository.RoleRepository;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.domain.repository.UserRepository;
import be.clinitrak.auth.dto.RefreshTokenRequest;
import be.clinitrak.auth.exception.AuthException;
import be.clinitrak.auth.security.JwtService;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@DisplayName("AuthService — verrouillage persistant, réutilisation de refresh token, compte désactivé")
class AuthServiceSessionRulesTest {

    RefreshTokenRepository rtRepo = mock(RefreshTokenRepository.class);
    UUID tenantId = UUID.randomUUID();
    User user = User.builder().email("a@b.be").tenantId(tenantId).roles(Set.of()).enabled(true).build();

    AuthService service() {
        user.setId(UUID.randomUUID());
        JwtService jwt = new JwtService(Base64.getEncoder()
            .encodeToString("0123456789abcdef0123456789abcdef0123456789abcdef".getBytes()), 900_000);
        return new AuthService(mock(AuthenticationManager.class), mock(UserRepository.class), mock(TenantRepository.class),
            mock(RoleRepository.class), rtRepo, jwt, mock(PasswordEncoder.class),
            mock(ModuleEntitlementService.class), mock(be.clinitrak.auth.license.LicenseService.class));
    }

    private RefreshToken token(boolean revoked) {
        RefreshToken t = RefreshToken.builder().token("t").user(user).tenantId(tenantId)
            .expiresAt(Instant.now().plusSeconds(600)).build();
        t.setRevoked(revoked);
        when(rtRepo.findByToken("t")).thenReturn(Optional.of(t));
        return t;
    }

    @Test
    @DisplayName("login et refresh ne annulent pas la transaction sur AuthException : le compteur d'échecs et la révocation sont conservés")
    void authExceptionDoesNotRollback() throws Exception {
        for (String name : new String[]{"login", "refresh"}) {
            var m = java.util.Arrays.stream(AuthService.class.getDeclaredMethods()).filter(x -> x.getName().equals(name)).findFirst().orElseThrow();
            assertThat(m.getAnnotation(Transactional.class).noRollbackFor()).contains(AuthException.class);
        }
    }

    @Test
    @DisplayName("Refresh token déjà utilisé présenté à nouveau : toutes les sessions de l'utilisateur sont révoquées")
    void reuseRevokesEverything() {
        AuthService s = service();
        token(true);
        assertThatThrownBy(() -> s.refresh(new RefreshTokenRequest("t"), mock(HttpServletRequest.class))).isInstanceOf(AuthException.class);
        verify(rtRepo).revokeAllByUserId(user.getId());
    }

    @Test
    @DisplayName("Compte désactivé : le refresh est refusé et les sessions sont révoquées")
    void disabledUserCannotRefresh() {
        AuthService s = service();
        user.setEnabled(false);
        token(false);
        assertThatThrownBy(() -> s.refresh(new RefreshTokenRequest("t"), mock(HttpServletRequest.class))).isInstanceOf(AuthException.class);
        verify(rtRepo).revokeAllByUserId(user.getId());
    }
}
