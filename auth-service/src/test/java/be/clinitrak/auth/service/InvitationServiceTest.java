package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.Invitation;
import be.clinitrak.auth.domain.entity.Role;
import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.entity.User;
import be.clinitrak.auth.domain.repository.InvitationRepository;
import be.clinitrak.auth.domain.repository.RoleRepository;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.domain.repository.UserRepository;
import be.clinitrak.auth.dto.InvitationAcceptRequest;
import be.clinitrak.auth.dto.InvitationRequest;
import be.clinitrak.auth.dto.InvitationResponse;
import be.clinitrak.auth.exception.InvalidRequestException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DisplayName("Invitation d'utilisateurs")
class InvitationServiceTest {

    static final UUID TENANT = UUID.randomUUID();
    static final Instant NOW = Instant.parse("2026-06-15T10:00:00Z");

    InvitationRepository invitations = mock(InvitationRepository.class);
    TenantRepository tenants = mock(TenantRepository.class);
    RoleRepository roles = mock(RoleRepository.class);
    UserRepository users = mock(UserRepository.class);
    InvitationMailer mailer = mock(InvitationMailer.class);
    BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(4);
    Clock clock = Clock.fixed(NOW, ZoneId.of("UTC"));
    InvitationService service;

    @BeforeEach
    void setUp() {
        service = new InvitationService(invitations, tenants, roles, users, encoder, mailer, clock);
        when(tenants.findById(TENANT)).thenReturn(Optional.of(Tenant.builder().slug("hx").name("Hôpital X").build()));
        when(roles.findByNameAndTenantId("ROLE_PHARMACIST", null))
            .thenReturn(Optional.of(Role.builder().name("ROLE_PHARMACIST").build()));
        when(invitations.save(any(Invitation.class))).thenAnswer(i -> {
            Invitation inv = i.getArgument(0);
            inv.setId(UUID.randomUUID());
            return inv;
        });
        when(invitations.findOpen(any(), anyString())).thenReturn(List.of());
        when(mailer.send(any(), any(), anyString(), anyString(), anyString(), anyString())).thenReturn(true);
    }

    private InvitationRequest request(String... r) {
        return new InvitationRequest("Nouveau@Hopital.be", "Nina", "Nouvel", Set.of(r));
    }

    @Test
    @DisplayName("création : jeton envoyé par email, seul son hash est stocké, validité 7 jours")
    void create() {
        InvitationResponse r = service.invite(TENANT, request("ROLE_PHARMACIST"), "admin@h.be");

        ArgumentCaptor<String> token = ArgumentCaptor.forClass(String.class);
        verify(mailer).send(eq(TENANT), any(), eq("nouveau@hopital.be"), eq("Nina"), eq("Hôpital X"), token.capture());
        ArgumentCaptor<Invitation> saved = ArgumentCaptor.forClass(Invitation.class);
        verify(invitations).save(saved.capture());
        assertThat(saved.getValue().getTokenHash()).hasSize(64).isNotEqualTo(token.getValue());
        assertThat(token.getValue()).hasSizeGreaterThan(40);
        assertThat(saved.getValue().getExpiresAt()).isEqualTo(NOW.plus(Duration.ofDays(7)));
        assertThat(r.emailSent()).isTrue();
        assertThat(r.email()).isEqualTo("nouveau@hopital.be");
    }

    @Test
    @DisplayName("refusés : ROLE_SUPER_ADMIN, rôle inconnu, email déjà inscrit")
    void refusals() {
        assertThatThrownBy(() -> service.invite(TENANT, request("ROLE_SUPER_ADMIN"), "a"))
            .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> service.invite(TENANT, request("ROLE_INCONNU"), "a"))
            .isInstanceOf(InvalidRequestException.class);
        when(users.existsByEmailIgnoreCaseAndTenantId("nouveau@hopital.be", TENANT)).thenReturn(true);
        assertThatThrownBy(() -> service.invite(TENANT, request("ROLE_PHARMACIST"), "a"))
            .isInstanceOf(InvalidRequestException.class);
        verify(invitations, never()).save(any());
    }

    @Test
    @DisplayName("ré-invitation : l'invitation précédente est révoquée")
    void reinvite() {
        Invitation old = Invitation.builder().tenantId(TENANT).email("nouveau@hopital.be").build();
        when(invitations.findOpen(TENANT, "nouveau@hopital.be")).thenReturn(List.of(old));
        service.invite(TENANT, request("ROLE_PHARMACIST"), "a");
        assertThat(old.getRevokedAt()).isEqualTo(NOW);
    }

    @Test
    @DisplayName("acceptation : compte créé avec mot de passe haché ; second usage, expiration et jeton inconnu refusés")
    void accept() {
        service.invite(TENANT, request("ROLE_PHARMACIST"), "a");
        ArgumentCaptor<String> token = ArgumentCaptor.forClass(String.class);
        verify(mailer).send(any(), any(), anyString(), anyString(), anyString(), token.capture());
        ArgumentCaptor<Invitation> saved = ArgumentCaptor.forClass(Invitation.class);
        verify(invitations).save(saved.capture());
        Invitation inv = saved.getValue();
        when(invitations.findByTokenHash(inv.getTokenHash())).thenReturn(Optional.of(inv));

        assertThat(service.accept(new InvitationAcceptRequest(token.getValue(), "Un-bon-mot-de-passe"))).isEqualTo("nouveau@hopital.be");
        ArgumentCaptor<User> user = ArgumentCaptor.forClass(User.class);
        verify(users).save(user.capture());
        assertThat(encoder.matches("Un-bon-mot-de-passe", user.getValue().getPasswordHash())).isTrue();
        assertThat(user.getValue().getTenantId()).isEqualTo(TENANT);
        assertThat(inv.getAcceptedAt()).isEqualTo(NOW);

        // second usage
        assertThatThrownBy(() -> service.accept(new InvitationAcceptRequest(token.getValue(), "autre-mot-de-passe")))
            .isInstanceOf(InvalidRequestException.class).hasMessage("Invitation invalide ou expirée");
        // jeton inconnu
        assertThatThrownBy(() -> service.accept(new InvitationAcceptRequest("n-importe-quoi", "autre-mot-de-passe")))
            .isInstanceOf(InvalidRequestException.class).hasMessage("Invitation invalide ou expirée");

        // expirée
        inv.setAcceptedAt(null);
        inv.setExpiresAt(NOW.minusSeconds(1));
        assertThatThrownBy(() -> service.accept(new InvitationAcceptRequest(token.getValue(), "autre-mot-de-passe")))
            .isInstanceOf(InvalidRequestException.class);
    }
}
