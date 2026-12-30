package be.clinitrak.auth.servicetoken;

import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.domain.repository.UserRepository;
import be.clinitrak.auth.security.JwtService;
import be.clinitrak.auth.service.ModuleEntitlementService;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DisplayName("Jeton de service (client credentials)")
class ServiceTokenServiceTest {

    static final String SECRET_B64 = "TW91dmlzLXRlc3QtY2xpbml0cmFrLXNlY3JldC1rZXktbXVzdC1iZS1hdC1sZWFzdC0zMi1ieXRlcw==";
    static final UUID TENANT = UUID.randomUUID();

    BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(4);
    TenantRepository tenants = mock(TenantRepository.class);
    UserRepository users = mock(UserRepository.class);
    ModuleEntitlementService modules = mock(ModuleEntitlementService.class);
    ServiceTokenService service;

    @BeforeEach
    void setUp() {
        var props = new ServiceClientProperties(List.of(
            new ServiceClientProperties.Client("batch-service", encoder.encode("s3cret-value"),
                List.of("ROLE_SERVICE_BATCH"))), 120L);
        service = new ServiceTokenService(props, encoder, new JwtService(SECRET_B64, 900000), tenants, users, modules);
        Tenant t = Tenant.builder().slug("hopital-x").name("X").build();
        when(tenants.findById(TENANT)).thenReturn(Optional.of(t));
        when(modules.getActiveModuleCodes(TENANT)).thenReturn(List.of("CTC", "PHARMACY"));
    }

    @Test
    @DisplayName("identifiants valides : jeton court, tenant, rôle de service et modules")
    void issues() {
        var issued = service.issue("batch-service", "s3cret-value", TENANT).orElseThrow();
        assertThat(issued.expiresInSeconds()).isEqualTo(120);
        Claims c = Jwts.parser().verifyWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(SECRET_B64))).build()
            .parseSignedClaims(issued.accessToken()).getPayload();
        assertThat(c.getSubject()).isEqualTo("service:batch-service");
        assertThat(c.get("tenantId", String.class)).isEqualTo(TENANT.toString());
        assertThat(c.get("typ", String.class)).isEqualTo("service");
        assertThat(c.get("roles", List.class)).containsExactly("ROLE_SERVICE_BATCH");
        assertThat(c.get("modules", List.class)).containsExactlyInAnyOrder("PHARMACY", "CTC");
        assertThat(c.getExpiration().getTime() - c.getIssuedAt().getTime()).isBetween(119_000L, 121_000L);
    }

    @Test
    @DisplayName("secret faux, client inconnu, tenant inconnu : refusés de façon indiscernable")
    void refuses() {
        assertThat(service.issue("batch-service", "mauvais", TENANT)).isEmpty();
        assertThat(service.issue("inconnu", "s3cret-value", TENANT)).isEmpty();
        assertThat(service.issue("batch-service", "s3cret-value", UUID.randomUUID())).isEmpty();
        assertThat(service.tenants("batch-service", "mauvais")).isEmpty();
        assertThat(service.recipients("batch-service", "mauvais", TENANT, "ROLE_PHARMACIST")).isEmpty();
    }

    @Test
    @DisplayName("aucun client configuré : personne ne s'authentifie")
    void noClients() {
        var empty = new ServiceTokenService(new ServiceClientProperties(null, null), encoder,
            new JwtService(SECRET_B64, 900000), tenants, users, modules);
        assertThat(empty.issue("batch-service", "s3cret-value", TENANT)).isEmpty();
    }

    @Test
    @DisplayName("user : seul un utilisateur actif du même tenant est résolu (nom affichable, sans autre donnée)")
    void resolvesOnlyActiveUsersOfTheTenant() {
        UUID id = UUID.randomUUID();
        var user = be.clinitrak.auth.domain.entity.User.builder().email("c@h.be").firstName("Cora").lastName("Dupont")
            .tenantId(TENANT).passwordHash("x").enabled(true).build();
        user.setId(id);
        when(users.findById(id)).thenReturn(Optional.of(user));

        assertThat(service.user(TENANT, id)).hasValueSatisfying(u -> {
            assertThat(u.displayName()).isEqualTo("Cora Dupont");
            assertThat(u.email()).isEqualTo("c@h.be");
        });
        assertThat(service.user(UUID.randomUUID(), id)).as("autre tenant").isEmpty();
        user.setEnabled(false);
        assertThat(service.user(TENANT, id)).as("désactivé").isEmpty();
        assertThat(service.isAuthorized("batch-service", "mauvais")).isFalse();
        assertThat(service.isAuthorized("batch-service", "s3cret-value")).isTrue();
    }
}
