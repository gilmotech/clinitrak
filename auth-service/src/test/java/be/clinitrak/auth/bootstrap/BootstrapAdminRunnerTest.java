package be.clinitrak.auth.bootstrap;

import be.clinitrak.auth.domain.entity.Role;
import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.entity.User;
import be.clinitrak.auth.domain.repository.RoleRepository;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.domain.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DisplayName("BootstrapAdminRunner — amorçage du premier SUPER_ADMIN")
class BootstrapAdminRunnerTest {

    private UserRepository users;
    private TenantRepository tenants;
    private RoleRepository roles;
    private PasswordEncoder encoder;
    private Tenant tenant;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        tenants = mock(TenantRepository.class);
        roles = mock(RoleRepository.class);
        encoder = mock(PasswordEncoder.class);
        when(encoder.encode(any())).thenReturn("hashed");
        tenant = Tenant.builder().slug("saintluc").name("SL").build();
        tenant.setId(UUID.randomUUID());
        when(roles.findByNameAndTenantId("ROLE_SUPER_ADMIN", null))
            .thenReturn(Optional.of(Role.builder().name("ROLE_SUPER_ADMIN").build()));
    }

    private void run(BootstrapProperties p) {
        new BootstrapAdminRunner(p, users, tenants, roles, encoder).run(new DefaultApplicationArguments());
    }

    @Test
    @DisplayName("variables vides : rien ne se passe")
    void disabledWhenEmpty() {
        run(new BootstrapProperties("", "", ""));
        run(new BootstrapProperties("a@b.be", "", ""));
        verify(users, never()).save(any());
    }

    @Test
    @DisplayName("crée le SUPER_ADMIN dans le tenant unique, mot de passe haché")
    void createsInSingleTenant() {
        when(users.existsByRoleName("ROLE_SUPER_ADMIN")).thenReturn(false);
        when(tenants.findAll()).thenReturn(List.of(tenant));
        run(new BootstrapProperties("Admin@B.be", "Passw0rd!x", ""));
        ArgumentCaptor<User> cap = ArgumentCaptor.forClass(User.class);
        verify(users).save(cap.capture());
        assertThat(cap.getValue().getEmail()).isEqualTo("admin@b.be");
        assertThat(cap.getValue().getTenantId()).isEqualTo(tenant.getId());
        assertThat(cap.getValue().getPasswordHash()).isEqualTo("hashed");
        assertThat(cap.getValue().getRoles()).extracting(Role::getName).containsExactly("ROLE_SUPER_ADMIN");
    }

    @Test
    @DisplayName("créé une seule fois : un second démarrage ne fait rien")
    void onlyOnce() {
        when(users.existsByRoleName("ROLE_SUPER_ADMIN")).thenReturn(false, true);
        when(tenants.findAll()).thenReturn(List.of(tenant));
        BootstrapProperties p = new BootstrapProperties("a@b.be", "Passw0rd!x", "");
        run(p);
        run(p);
        verify(users, times(1)).save(any());
    }

    @Test
    @DisplayName("plusieurs tenants sans slug : erreur claire, rien créé")
    void ambiguousTenant() {
        when(tenants.findAll()).thenReturn(List.of(tenant, Tenant.builder().slug("b").name("B").build()));
        assertThatThrownBy(() -> run(new BootstrapProperties("a@b.be", "Passw0rd!x", "")))
            .isInstanceOf(IllegalStateException.class).hasMessageContaining("tenant-slug");
        verify(users, never()).save(any());
    }

    @Test
    @DisplayName("slug fourni : tenant désigné ; slug inconnu : erreur")
    void explicitSlug() {
        when(tenants.findBySlugAndActiveTrue("saintluc")).thenReturn(Optional.of(tenant));
        run(new BootstrapProperties("a@b.be", "Passw0rd!x", "SaintLuc"));
        verify(users).save(any(User.class));
        assertThatThrownBy(() -> run(new BootstrapProperties("a@b.be", "Passw0rd!x", "nope")))
            .isInstanceOf(IllegalStateException.class);
    }

    @Test
    @DisplayName("mot de passe trop court refusé, sans l'afficher")
    void shortPassword() {
        assertThatThrownBy(() -> run(new BootstrapProperties("a@b.be", "short", "")))
            .isInstanceOf(IllegalStateException.class)
            .satisfies(e -> assertThat(e.getMessage()).doesNotContain("short"));
    }

    @Test
    @DisplayName("toString ne divulgue pas le mot de passe")
    void toStringMasksPassword() {
        assertThat(new BootstrapProperties("a@b.be", "Secret123!", "x").toString()).doesNotContain("Secret123!");
    }
}
