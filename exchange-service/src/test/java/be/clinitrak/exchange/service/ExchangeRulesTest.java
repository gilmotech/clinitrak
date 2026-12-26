package be.clinitrak.exchange.service;

import be.clinitrak.exchange.domain.entity.ExchangeMessage;
import be.clinitrak.exchange.domain.entity.ExchangeRequest;
import be.clinitrak.exchange.domain.entity.ExternalUser;
import be.clinitrak.exchange.domain.enums.ExchangeStatus;
import be.clinitrak.exchange.domain.enums.SenderType;
import be.clinitrak.exchange.domain.repository.ExchangeDocumentRepository;
import be.clinitrak.exchange.domain.repository.ExchangeMessageRepository;
import be.clinitrak.exchange.domain.repository.ExchangeRequestRepository;
import be.clinitrak.exchange.domain.repository.ExternalUserRepository;
import be.clinitrak.exchange.exception.ExchangeException;
import be.clinitrak.exchange.security.ExchangeJwtService;
import be.clinitrak.exchange.dto.ExternalUserLoginRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Règles de statut, de propriété des messages et d'authentification d'Exchange. */
@ExtendWith(MockitoExtension.class)
@DisplayName("Exchange — règles métier")
class ExchangeRulesTest {

    private static final String TENANT = "saintluc";

    @Mock ExchangeRequestRepository requests;
    @Mock ExternalUserRepository users;
    @Mock ExchangeDocumentRepository documents;
    @Mock ExchangeMessageRepository messages;
    @Mock PasswordEncoder encoder;
    @Mock ExchangeJwtService jwt;

    ExchangeRequestService requestService;
    ExchangeMessageService messageService;
    ExternalUser owner;
    ExchangeRequest request;
    UUID ownerId = UUID.randomUUID();
    UUID requestId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        be.clinitrak.exchange.tenant.ExchangeTenants tenants = mock(be.clinitrak.exchange.tenant.ExchangeTenants.class);
        be.clinitrak.exchange.tenant.TenantScope scope = new be.clinitrak.exchange.tenant.TenantScope(TENANT, List.of(TENANT));
        lenient().when(tenants.external(TENANT)).thenReturn(scope);
        lenient().when(tenants.internal(TENANT)).thenReturn(scope);
        requestService = new ExchangeRequestService(requests, users, documents, mock(ExchangeRequestFields.class), tenants,
            mock(be.clinitrak.exchange.domain.repository.ExchangeRequestOpinionRepository.class), TestDestinations.service());
        messageService = new ExchangeMessageService(messages, requests, requestService, tenants);
        owner = mock(ExternalUser.class);
        lenient().when(owner.getId()).thenReturn(ownerId);
        request = new ExchangeRequest();
        request.setExternalUser(owner);
        request.setStatus(ExchangeStatus.SUBMITTED);
        request.setTenantId(TENANT);
        lenient().when(requests.findByIdAndTenantIdInAndDeletedFalse(requestId, List.of(TENANT))).thenReturn(Optional.of(request));
        lenient().when(requests.save(any())).thenAnswer(i -> i.getArgument(0));
        lenient().when(documents.findByRequest_IdAndDeletedFalse(any())).thenReturn(java.util.List.of());
    }

    private static HttpStatus statusOf(Throwable t) {
        return ((ExchangeException) t).getStatus();
    }

    @Test
    @DisplayName("Parcours interne valide, puis statuts finaux et brouillon refusés (409)")
    void statusTransitions() {
        requestService.updateStatus(requestId, ExchangeStatus.UNDER_REVIEW, TENANT);
        requestService.updateStatus(requestId, ExchangeStatus.MORE_INFO, TENANT);
        requestService.updateStatus(requestId, ExchangeStatus.UNDER_REVIEW, TENANT);
        requestService.updateStatus(requestId, ExchangeStatus.ACCEPTED, TENANT);
        assertThat(request.getStatus()).isEqualTo(ExchangeStatus.ACCEPTED);

        assertThatThrownBy(() -> requestService.updateStatus(requestId, ExchangeStatus.REJECTED, TENANT))
            .isInstanceOf(ExchangeException.class).satisfies(e -> assertThat(statusOf(e)).isEqualTo(HttpStatus.CONFLICT));

        request.setStatus(ExchangeStatus.DRAFT);
        assertThatThrownBy(() -> requestService.updateStatus(requestId, ExchangeStatus.ACCEPTED, TENANT))
            .isInstanceOf(ExchangeException.class);
        request.setStatus(ExchangeStatus.SUBMITTED);
        assertThatThrownBy(() -> requestService.updateStatus(requestId, ExchangeStatus.DRAFT, TENANT))
            .isInstanceOf(ExchangeException.class);
    }

    @Test
    @DisplayName("Lien à une étude : seulement une fois la demande acceptée")
    void linkStudyOnlyWhenAccepted() {
        assertThatThrownBy(() -> requestService.linkStudy(requestId, "study-1", TENANT)).isInstanceOf(ExchangeException.class);
        request.setStatus(ExchangeStatus.ACCEPTED);
        requestService.linkStudy(requestId, "study-1", TENANT);
        assertThat(request.getInternalStudyId()).isEqualTo("study-1");
    }

    @Test
    @DisplayName("Un utilisateur externe ne lit ni n'écrit dans la demande d'un autre (403)")
    void messagesOwnership() {
        UUID other = UUID.randomUUID();
        assertThatThrownBy(() -> messageService.getByRequestForExternal(requestId, other, TENANT))
            .isInstanceOf(ExchangeException.class).satisfies(e -> assertThat(statusOf(e)).isEqualTo(HttpStatus.FORBIDDEN));
        assertThatThrownBy(() -> messageService.sendAsExternal(requestId, other, "bonjour", TENANT))
            .isInstanceOf(ExchangeException.class).satisfies(e -> assertThat(statusOf(e)).isEqualTo(HttpStatus.FORBIDDEN));
        verify(messages, never()).save(any());

        when(messages.save(any(ExchangeMessage.class))).thenAnswer(i -> i.getArgument(0));
        assertThat(messageService.sendAsExternal(requestId, ownerId, "bonjour", TENANT).senderType()).isEqualTo(SenderType.EXTERNAL);
    }

    @Test
    @DisplayName("Messagerie fermée pour un brouillon et pour une demande clôturée (409)")
    void messagesClosedStates() {
        for (ExchangeStatus s : new ExchangeStatus[]{ExchangeStatus.DRAFT, ExchangeStatus.ACCEPTED, ExchangeStatus.REJECTED}) {
            request.setStatus(s);
            assertThatThrownBy(() -> messageService.sendMessage(requestId, "u", SenderType.INTERNAL, "x", TENANT))
                .isInstanceOf(ExchangeException.class).satisfies(e -> assertThat(statusOf(e)).isEqualTo(HttpStatus.CONFLICT));
        }
        verify(messages, never()).save(any());
    }

    @Test
    @DisplayName("Connexion : compte inconnu et mot de passe faux donnent la même réponse 401")
    void loginDoesNotRevealAccounts() {
        ExternalUserService service = new ExternalUserService(users, encoder, jwt, org.mockito.Mockito.mock(ExternalUserMailer.class), java.time.Duration.ofHours(24));
        ExternalUser u = new ExternalUser();
        u.setPasswordHash("hash");
        when(users.findByEmailIgnoreCaseAndDeletedFalse("inconnu@x.be")).thenReturn(Optional.empty());
        when(users.findByEmailIgnoreCaseAndDeletedFalse("connu@x.be")).thenReturn(Optional.of(u));
        when(encoder.matches("mauvais", "hash")).thenReturn(false);

        Throwable a = org.assertj.core.api.Assertions.catchThrowable(() -> service.login(new ExternalUserLoginRequest("inconnu@x.be", "mauvais")));
        Throwable b = org.assertj.core.api.Assertions.catchThrowable(() -> service.login(new ExternalUserLoginRequest("connu@x.be", "mauvais")));
        assertThat(a).isInstanceOf(ExchangeException.class).hasMessage(b.getMessage());
        assertThat(statusOf(a)).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(statusOf(b)).isEqualTo(HttpStatus.UNAUTHORIZED);
    }
}
