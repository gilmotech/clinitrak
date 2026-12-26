package be.clinitrak.exchange.service;

import be.clinitrak.exchange.domain.entity.ExchangeMessage;
import be.clinitrak.exchange.domain.entity.ExchangeRequest;
import be.clinitrak.exchange.domain.entity.ExternalUser;
import be.clinitrak.exchange.domain.enums.ExchangeRequestType;
import be.clinitrak.exchange.domain.enums.ExchangeStatus;
import be.clinitrak.exchange.domain.enums.SenderType;
import be.clinitrak.exchange.domain.enums.TargetModule;
import be.clinitrak.exchange.domain.repository.ExchangeDocumentRepository;
import be.clinitrak.exchange.domain.repository.ExchangeMessageRepository;
import be.clinitrak.exchange.domain.repository.ExchangeRequestRepository;
import be.clinitrak.exchange.domain.repository.ExternalUserRepository;
import be.clinitrak.exchange.dto.ExchangeMessageResponse;
import be.clinitrak.exchange.dto.ExchangeRequestCreateRequest;
import be.clinitrak.exchange.dto.ExchangeRequestResponse;
import be.clinitrak.exchange.exception.ExchangeException;
import be.clinitrak.exchange.exception.ExchangeNotFoundException;
import be.clinitrak.exchange.module.TenantModuleDirectory;
import be.clinitrak.exchange.module.TenantModuleDirectory.TenantInfo;
import be.clinitrak.exchange.tenant.ExchangeTenants;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Rattachement au tenant canonique, sur des dépôts en mémoire : création par un externe (slug) retrouvée par l'API
 * interne (UUID), isolation entre tenants et entre propriétaires, tolérance de lecture des anciennes lignes (slug).
 */
@DisplayName("Rattachement des demandes d'échange au tenant canonique")
class ExchangeTenantAttachmentTest {

    static final UUID TENANT_A = UUID.randomUUID();
    static final UUID TENANT_B = UUID.randomUUID();
    static final String SLUG_A = "saintluc";
    static final String SLUG_B = "autrehopital";

    final List<ExchangeRequest> store = new ArrayList<>();
    final List<ExchangeMessage> messageStore = new ArrayList<>();
    final ExchangeRequestRepository requests = mock(ExchangeRequestRepository.class);
    final ExchangeMessageRepository messages = mock(ExchangeMessageRepository.class);
    final ExternalUserRepository users = mock(ExternalUserRepository.class);
    final ExchangeDocumentRepository documents = mock(ExchangeDocumentRepository.class);
    final TenantModuleDirectory directory = mock(TenantModuleDirectory.class);
    ExchangeRequestService service;
    ExchangeMessageService messageService;
    ExternalUser alice;
    ExternalUser bob;

    @BeforeEach
    void setUp() {
        when(directory.infoOf(SLUG_A)).thenReturn(Optional.of(new TenantInfo(TENANT_A, SLUG_A, List.of("EXCHANGE"))));
        when(directory.infoOf(TENANT_A.toString())).thenReturn(Optional.of(new TenantInfo(TENANT_A, SLUG_A, List.of("EXCHANGE"))));
        when(directory.infoOf(SLUG_B)).thenReturn(Optional.of(new TenantInfo(TENANT_B, SLUG_B, List.of("EXCHANGE"))));
        when(directory.infoOf(TENANT_B.toString())).thenReturn(Optional.of(new TenantInfo(TENANT_B, SLUG_B, List.of("EXCHANGE"))));
        when(directory.infoOf("fantome")).thenReturn(Optional.empty());

        alice = user();
        bob = user();
        when(users.findById(alice.getId())).thenReturn(Optional.of(alice));
        when(users.findById(bob.getId())).thenReturn(Optional.of(bob));
        when(documents.findByRequest_IdAndDeletedFalse(any())).thenReturn(List.of());

        when(requests.save(any(ExchangeRequest.class))).thenAnswer(i -> {
            ExchangeRequest r = i.getArgument(0);
            if (r.getId() == null) {
                r.setId(UUID.randomUUID());
                store.add(r);
            }
            return r;
        });
        when(requests.findByIdAndTenantIdInAndDeletedFalse(any(), anyCollection())).thenAnswer(i -> store.stream()
            .filter(r -> r.getId().equals(i.getArgument(0)) && ((Collection<?>) i.getArgument(1)).contains(r.getTenantId()))
            .findFirst());
        when(requests.findByTenantIdInAndDeletedFalse(anyCollection())).thenAnswer(i -> store.stream()
            .filter(r -> ((Collection<?>) i.getArgument(0)).contains(r.getTenantId())).toList());
        when(requests.findByExternalUser_IdAndTenantIdInAndDeletedFalse(any(), anyCollection())).thenAnswer(i -> store.stream()
            .filter(r -> r.getExternalUser().getId().equals(i.getArgument(0))
                && ((Collection<?>) i.getArgument(1)).contains(r.getTenantId())).toList());
        when(messages.save(any(ExchangeMessage.class))).thenAnswer(i -> {
            messageStore.add(i.getArgument(0));
            return i.getArgument(0);
        });
        when(messages.findByRequest_IdAndTenantIdInAndDeletedFalseOrderBySentAtAsc(any(), anyCollection())).thenAnswer(i ->
            messageStore.stream().filter(m -> m.getRequest().getId().equals(i.getArgument(0))
                && ((Collection<?>) i.getArgument(1)).contains(m.getTenantId())).toList());

        ExchangeTenants tenants = new ExchangeTenants(directory);
        service = new ExchangeRequestService(requests, users, documents, mock(ExchangeRequestFields.class), tenants,
            mock(be.clinitrak.exchange.domain.repository.ExchangeRequestOpinionRepository.class), TestDestinations.service());
        messageService = new ExchangeMessageService(messages, requests, service, tenants);
    }

    private static ExternalUser user() {
        ExternalUser u = mock(ExternalUser.class);
        when(u.getId()).thenReturn(UUID.randomUUID());
        return u;
    }

    private ExchangeRequestResponse createAs(ExternalUser u, String tenantKey) {
        return service.create(new ExchangeRequestCreateRequest(TargetModule.CE, ExchangeRequestType.NEW_STUDY, "Titre", null),
            u.getId(), tenantKey);
    }

    private ExchangeRequest legacyRow(ExternalUser owner, String tenantId, ExchangeStatus status) {
        ExchangeRequest r = new ExchangeRequest();
        r.setId(UUID.randomUUID());
        r.setExternalUser(owner);
        r.setTenantId(tenantId);
        r.setStatus(status);
        r.setTitle("Ancienne");
        store.add(r);
        return r;
    }

    @Test
    @DisplayName("création par un externe (slug) : stockée sous l'UUID, retrouvée par l'API interne (UUID du jeton)")
    void createdWithSlugIsFoundByInternalApi() {
        ExchangeRequestResponse created = createAs(alice, SLUG_A);

        assertThat(store).singleElement().satisfies(r -> assertThat(r.getTenantId()).isEqualTo(TENANT_A.toString()));
        assertThat(service.getAllForTenant(TENANT_A.toString())).extracting(ExchangeRequestResponse::id)
            .containsExactly(created.id());
        assertThat(service.getAllForTenant(TENANT_B.toString())).isEmpty();
    }

    @Test
    @DisplayName("création : tenant inconnu 404, absent 400, rien n'est enregistré ni lu")
    void createRefusesUnknownTenant() {
        assertThatThrownBy(() -> createAs(alice, "fantome")).isInstanceOf(ExchangeException.class)
            .extracting("status").isEqualTo(HttpStatus.NOT_FOUND);
        assertThatThrownBy(() -> createAs(alice, null)).isInstanceOf(ExchangeException.class)
            .extracting("status").isEqualTo(HttpStatus.BAD_REQUEST);
        verify(requests, never()).save(any());
        verify(users, never()).findById(any());
    }

    @Test
    @DisplayName("isolation : un externe ne voit ni la demande d'un autre tenant (404) ni celle d'un autre propriétaire (403)")
    void isolation() {
        ExchangeRequestResponse aliceRequest = createAs(alice, SLUG_A);

        assertThat(service.getById(aliceRequest.id(), alice.getId(), SLUG_A).id()).isEqualTo(aliceRequest.id());
        // même propriétaire mais autre tenant : introuvable
        assertThatThrownBy(() -> service.getById(aliceRequest.id(), alice.getId(), SLUG_B))
            .isInstanceOf(ExchangeNotFoundException.class);
        // même tenant mais autre propriétaire : refusé
        assertThatThrownBy(() -> service.getById(aliceRequest.id(), bob.getId(), SLUG_A))
            .isInstanceOf(ExchangeException.class).extracting("status").isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(service.getByUser(bob.getId(), SLUG_A)).isEmpty();
        assertThat(service.getByUser(alice.getId(), SLUG_B)).isEmpty();
        // le slug n'est pas un passe-droit : l'UUID de l'autre tenant ne l'est pas non plus
        assertThatThrownBy(() -> service.getById(aliceRequest.id(), alice.getId(), TENANT_B.toString()))
            .isInstanceOf(ExchangeNotFoundException.class);
    }

    @Test
    @DisplayName("tolérance : une ancienne ligne stockée sous le slug reste lisible par son propriétaire et le personnel du tenant")
    void legacySlugRowsStayReadable() {
        ExchangeRequest legacy = legacyRow(alice, SLUG_A, ExchangeStatus.SUBMITTED);
        ExchangeRequest otherTenant = legacyRow(alice, SLUG_B, ExchangeStatus.SUBMITTED);

        assertThat(service.getByUser(alice.getId(), SLUG_A)).extracting(ExchangeRequestResponse::id)
            .containsExactly(legacy.getId());
        assertThat(service.getById(legacy.getId(), alice.getId(), SLUG_A)).isNotNull();
        assertThat(service.getAllForTenant(TENANT_A.toString())).extracting(ExchangeRequestResponse::id)
            .containsExactly(legacy.getId());
        // et jamais l'inverse : le slug d'un autre tenant ne donne pas accès
        assertThatThrownBy(() -> service.getById(otherTenant.getId(), alice.getId(), SLUG_A))
            .isInstanceOf(ExchangeNotFoundException.class);
        assertThat(service.updateStatus(legacy.getId(), ExchangeStatus.UNDER_REVIEW, TENANT_A.toString()).status())
            .isEqualTo(ExchangeStatus.UNDER_REVIEW);
    }

    @Test
    @DisplayName("messagerie : message externe stocké sous l'UUID, visible du personnel (UUID) et du propriétaire (slug) seulement")
    void messagesFollowCanonicalTenant() {
        ExchangeRequest legacy = legacyRow(alice, SLUG_A, ExchangeStatus.SUBMITTED);

        ExchangeMessageResponse sent = messageService.sendAsExternal(legacy.getId(), alice.getId(), "bonjour", SLUG_A);

        assertThat(messageStore).singleElement().satisfies(m -> assertThat(m.getTenantId()).isEqualTo(TENANT_A.toString()));
        assertThat(messageService.getByRequest(legacy.getId(), TENANT_A.toString())).extracting(ExchangeMessageResponse::id)
            .containsExactly(sent.id());
        assertThat(messageService.getByRequestForExternal(legacy.getId(), alice.getId(), SLUG_A)).hasSize(1);
        assertThat(messageService.getByRequest(legacy.getId(), TENANT_B.toString())).isEmpty();
        assertThatThrownBy(() -> messageService.getByRequestForExternal(legacy.getId(), bob.getId(), SLUG_A))
            .isInstanceOf(ExchangeException.class).extracting("status").isEqualTo(HttpStatus.FORBIDDEN);
        assertThatThrownBy(() -> messageService.sendMessage(legacy.getId(), "staff", SenderType.INTERNAL, "x", TENANT_B.toString()))
            .isInstanceOf(ExchangeNotFoundException.class);
    }

    @Test
    @DisplayName("rattachement administrateur : réécrit le slug du seul tenant de l'appelant, 0 s'il n'y a rien, idempotent")
    void reattachment() {
        ExchangeTenantReattachmentService reattach = new ExchangeTenantReattachmentService(requests, messages, documents,
            new ExchangeTenants(directory));
        when(requests.reattachTenant(eq(TENANT_A.toString()), anyCollection())).thenReturn(3, 0);
        when(messages.reattachTenant(eq(TENANT_A.toString()), anyCollection())).thenReturn(5, 0);
        when(documents.reattachTenant(eq(TENANT_A.toString()), anyCollection())).thenReturn(1, 0);

        assertThat(reattach.reattach(TENANT_A.toString())).isEqualTo(new ExchangeTenantReattachmentService.Result(3, 5, 1));
        assertThat(reattach.reattach(TENANT_A.toString())).isEqualTo(new ExchangeTenantReattachmentService.Result(0, 0, 0));
        verify(requests, org.mockito.Mockito.times(2)).reattachTenant(TENANT_A.toString(), List.of(SLUG_A));
        verify(requests, never()).reattachTenant(eq(TENANT_B.toString()), anyCollection());
    }

    @Test
    @DisplayName("rattachement : annuaire muet (slug inconnu) = rien n'est deviné ni modifié")
    void reattachmentWithoutSlugDoesNothing() {
        TenantModuleDirectory down = mock(TenantModuleDirectory.class);
        when(down.infoOf(anyString())).thenThrow(new IllegalStateException("panne"));
        ExchangeTenantReattachmentService reattach = new ExchangeTenantReattachmentService(requests, messages, documents,
            new ExchangeTenants(down));

        assertThat(reattach.reattach(TENANT_A.toString())).isEqualTo(new ExchangeTenantReattachmentService.Result(0, 0, 0));
        verify(requests, never()).reattachTenant(any(), anyCollection());
    }
}
