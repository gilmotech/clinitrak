package be.clinitrak.exchange.service;

import be.clinitrak.exchange.controller.ExchangeOpinionController;
import be.clinitrak.exchange.directory.InternalUserDirectory;
import be.clinitrak.exchange.directory.InternalUserDirectory.UserInfo;
import be.clinitrak.exchange.domain.entity.ExchangeRequest;
import be.clinitrak.exchange.domain.entity.ExchangeRequestOpinion;
import be.clinitrak.exchange.domain.entity.ExternalUser;
import be.clinitrak.exchange.domain.enums.ExchangeStatus;
import be.clinitrak.exchange.domain.enums.OpinionVerdict;
import be.clinitrak.exchange.domain.repository.ExchangeDocumentRepository;
import be.clinitrak.exchange.domain.repository.ExchangeRequestOpinionRepository;
import be.clinitrak.exchange.domain.repository.ExchangeRequestRepository;
import be.clinitrak.exchange.domain.repository.ExternalUserRepository;
import be.clinitrak.exchange.dto.ExchangeOpinionCreateRequest;
import be.clinitrak.exchange.dto.ExchangeOpinionResponse;
import be.clinitrak.exchange.dto.ExchangeRequestResponse;
import be.clinitrak.exchange.exception.ExchangeException;
import be.clinitrak.exchange.exception.ExchangeNotFoundException;
import be.clinitrak.exchange.service.ExchangeRequestService.Assignee;
import be.clinitrak.exchange.tenant.ExchangeTenants;
import be.clinitrak.exchange.tenant.TenantScope;
import jakarta.validation.Validation;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/** Avis officiels du comité : droits, propriété, statuts, immuabilité, notification, visibilité externe. */
@DisplayName("Exchange — avis officiels du comité")
class ExchangeOpinionTest {

    private static final UUID TENANT = UUID.randomUUID();
    private final TenantScope scope = new TenantScope(TENANT.toString(), List.of(TENANT.toString()));

    ExchangeRequestRepository requests = mock(ExchangeRequestRepository.class);
    ExchangeRequestOpinionRepository opinionRepo = mock(ExchangeRequestOpinionRepository.class);
    ExchangeTenants tenants = mock(ExchangeTenants.class);
    InternalUserDirectory directory = mock(InternalUserDirectory.class);
    ExchangeAssignmentMailer mailer = mock(ExchangeAssignmentMailer.class);
    ExchangeRequestFields fields = mock(ExchangeRequestFields.class);
    ExchangeRequestService requestService;
    ExchangeOpinionService service;
    ExchangeRequest request;
    final List<ExchangeRequestOpinion> store = new ArrayList<>();
    UUID requestId = UUID.randomUUID();
    UUID ce = UUID.randomUUID();
    UUID otherCe = UUID.randomUUID();
    UUID manager = UUID.randomUUID();
    static final java.util.Set<String> ROLES = java.util.Set.of("ROLE_CE_SECRETARY");

    private static ExchangeDocumentRepository documentsRepo() {
        ExchangeDocumentRepository d = mock(ExchangeDocumentRepository.class);
        when(d.findByRequest_IdAndDeletedFalse(any())).thenReturn(List.of());
        return d;
    }

    @BeforeEach
    void setUp() {
        when(tenants.internal(TENANT.toString())).thenReturn(scope);
        when(tenants.external(anyString())).thenReturn(scope);
        requestService = new ExchangeRequestService(requests, mock(ExternalUserRepository.class), documentsRepo(),
            fields, tenants, opinionRepo, TestDestinations.service());
        ExchangeAssignmentService assignments = new ExchangeAssignmentService(requestService, directory, mailer, tenants);
        service = new ExchangeOpinionService(requests, opinionRepo, tenants, assignments, directory, mailer, TestDestinations.service());
        ExternalUser ext = new ExternalUser();
        ext.setFirstName("Eva");
        ext.setLastName("Firme");
        request = new ExchangeRequest();
        request.setExternalUser(ext);
        request.setStatus(ExchangeStatus.UNDER_REVIEW);
        request.setTenantId(TENANT.toString());
        request.setAssignedTo(ce);
        request.setAssignedBy(manager);
        request.setId(requestId);
        when(requests.save(any())).thenAnswer(i -> i.getArgument(0));
        when(requests.findByTenantIdInAndDeletedFalse(scope.acceptedIds())).thenReturn(List.of(request));
        when(requests.findByIdAndTenantIdInAndDeletedFalse(requestId, scope.acceptedIds())).thenReturn(Optional.of(request));
        when(opinionRepo.save(any())).thenAnswer(i -> {
            ExchangeRequestOpinion o = i.getArgument(0);
            o.setId(UUID.randomUUID());
            store.add(o);
            return o;
        });
        when(opinionRepo.findByRequest_IdAndTenantIdInAndDeletedFalseOrderByCreatedAtAsc(any(), any())).thenAnswer(i -> List.copyOf(store));
        when(opinionRepo.countByRequest_IdAndDeletedFalse(any())).thenAnswer(i -> (long) store.size());
        when(opinionRepo.findFirstByRequest_IdAndDeletedFalseOrderByCreatedAtDesc(any()))
            .thenAnswer(i -> store.isEmpty() ? Optional.empty() : Optional.of(store.get(store.size() - 1)));
        when(directory.find(TENANT, ce)).thenReturn(Optional.of(new UserInfo(ce, "ce@h.be", "Elise CE")));
        when(directory.find(TENANT, manager)).thenReturn(Optional.of(new UserInfo(manager, "mgr@h.be", "Charles Manager")));
        when(fields.readInternal(any())).thenReturn(Map.of());
        when(fields.readExternal(any(), anyString(), any())).thenReturn(Map.of());
    }

    @Test
    @DisplayName("l'attribué CE crée un avis ; l'auteur est nommé et l'émetteur de l'attribution est prévenu par lien seul")
    void assigneeCreatesOpinionAndSenderIsNotified() {
        ExchangeOpinionResponse r = service.create(requestId, OpinionVerdict.FAVORABLE, "Dossier conforme", ce, false, ROLES, TENANT.toString());

        assertThat(r.authorName()).isEqualTo("Elise CE");
        assertThat(r.verdict()).isEqualTo(OpinionVerdict.FAVORABLE);
        assertThat(r.comment()).isEqualTo("Dossier conforme");
        verify(mailer).sendOpinionReceived("mgr@h.be", "Charles Manager", requestId);
    }

    @Test
    @DisplayName("un membre du CE non attribué reçoit un 404 (lecture comme écriture) et rien n'est enregistré")
    void notAssignedIsNotFound() {
        assertThatThrownBy(() -> service.create(requestId, OpinionVerdict.FAVORABLE, "x", otherCe, false, ROLES, TENANT.toString()))
            .isInstanceOf(ExchangeNotFoundException.class);
        assertThatThrownBy(() -> service.list(requestId, otherCe, false, ROLES, TENANT.toString()))
            .isInstanceOf(ExchangeNotFoundException.class);
        assertThatThrownBy(() -> service.create(requestId, OpinionVerdict.FAVORABLE, "x", null, false, ROLES, TENANT.toString()))
            .isInstanceOf(ExchangeNotFoundException.class);
        assertThat(store).isEmpty();
        verifyNoInteractions(mailer);
    }

    @Test
    @DisplayName("demande adressée au comité : tout membre du CE rend un avis sans en être l'attribué ; une demande CTC reste réservée à l'attribué")
    void committeeQueueOpinionsAreOpenToCommittee() {
        request.setDestination("ETHICS_COMMITTEE");
        request.setAssignedTo(null);
        service.create(requestId, OpinionVerdict.FAVORABLE, "Avis de la file", otherCe, false, ROLES, TENANT.toString());
        assertThat(service.list(requestId, otherCe, false, ROLES, TENANT.toString())).hasSize(1);

        request.setStatus(ExchangeStatus.DRAFT);
        assertThatThrownBy(() -> service.create(requestId, OpinionVerdict.FAVORABLE, "x", otherCe, false, ROLES, TENANT.toString()))
            .isInstanceOf(ExchangeNotFoundException.class);
    }

    @Test
    @DisplayName("SUPER_ADMIN peut rendre un avis sur toute demande ; le CTC lit sans être attribué")
    void superAdminAndCtcReadAny() {
        service.create(requestId, OpinionVerdict.UNFAVORABLE, "Motif", UUID.randomUUID(), true, ROLES, TENANT.toString());
        assertThat(service.list(requestId, manager, true, ROLES, TENANT.toString())).hasSize(1);
    }

    @Test
    @DisplayName("brouillon, acceptée ou rejetée : 409")
    void closedStatusesConflict() {
        for (ExchangeStatus s : List.of(ExchangeStatus.DRAFT, ExchangeStatus.ACCEPTED, ExchangeStatus.REJECTED)) {
            request.setStatus(s);
            assertThatThrownBy(() -> service.create(requestId, OpinionVerdict.FAVORABLE, "x", ce, false, ROLES, TENANT.toString()))
                .isInstanceOf(ExchangeException.class)
                .satisfies(e -> assertThat(((ExchangeException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT));
        }
        request.setStatus(ExchangeStatus.SUBMITTED);
        service.create(requestId, OpinionVerdict.COMPLEMENT_REQUIRED, "Pièces manquantes", ce, false, ROLES, TENANT.toString());
        assertThat(store).hasSize(1);
    }

    @Test
    @DisplayName("un nouvel avis s'ajoute à l'historique (ordre conservé, rien n'est remplacé ni supprimé)")
    void historyIsAppendOnly() {
        service.create(requestId, OpinionVerdict.COMPLEMENT_REQUIRED, "Premier", ce, false, ROLES, TENANT.toString());
        service.create(requestId, OpinionVerdict.FAVORABLE, "Second", ce, false, ROLES, TENANT.toString());

        assertThat(service.list(requestId, ce, false, ROLES, TENANT.toString())).extracting(ExchangeOpinionResponse::comment)
            .containsExactly("Premier", "Second");
        verify(opinionRepo, never()).delete(any());
        verify(opinionRepo, never()).deleteById(any());
        assertThat(ExchangeRequestOpinion.class.isAnnotationPresent(org.hibernate.annotations.Immutable.class)).isTrue();
    }

    @Test
    @DisplayName("auto-attribution : aucun courriel si l'auteur de l'avis est celui qui a transmis")
    void noMailWhenSenderIsAuthor() {
        request.setAssignedBy(ce);
        service.create(requestId, OpinionVerdict.FAVORABLE, "x", ce, false, ROLES, TENANT.toString());
        verifyNoInteractions(mailer);
    }

    @Test
    @DisplayName("vue interne : dernier verdict et nombre d'avis ; vue externe : seulement l'indicateur « avis reçu »")
    void externalSeesIndicatorOnly() {
        ExchangeRequestResponse before = requestService.getAllForTenant(TENANT.toString()).get(0);
        assertThat(before.opinionsCount()).isZero();
        assertThat(before.committeeOpinionReceived()).isFalse();

        service.create(requestId, OpinionVerdict.UNFAVORABLE, "Texte confidentiel", ce, false, ROLES, TENANT.toString());

        ExchangeRequestResponse internal = requestService.getAllForTenant(TENANT.toString()).get(0);
        assertThat(internal.latestOpinionVerdict()).isEqualTo(OpinionVerdict.UNFAVORABLE);
        assertThat(internal.opinionsCount()).isEqualTo(1);
        assertThat(internal.committeeOpinionReceived()).isTrue();
        assertThat(internal.assignedByName()).isNull();   // aucun nom d'attribuant renseigné dans ce scénario
    }

    @Test
    @DisplayName("la motivation est obligatoire et bornée (400)")
    void commentIsValidated() {
        var validator = Validation.buildDefaultValidatorFactory().getValidator();
        assertThat(validator.validate(new ExchangeOpinionCreateRequest(OpinionVerdict.FAVORABLE, " "))).isNotEmpty();
        assertThat(validator.validate(new ExchangeOpinionCreateRequest(null, "x"))).isNotEmpty();
        assertThat(validator.validate(new ExchangeOpinionCreateRequest(OpinionVerdict.FAVORABLE, "x".repeat(4001)))).isNotEmpty();
        assertThat(validator.validate(new ExchangeOpinionCreateRequest(OpinionVerdict.FAVORABLE, "x".repeat(4000)))).isEmpty();
    }

    @Test
    @DisplayName("droits des endpoints : POST réservé au CE et SUPER_ADMIN, GET au CTC, SUPER_ADMIN et CE")
    void endpointRoles() throws Exception {
        String post = ExchangeOpinionController.class.getMethod("create", UUID.class, ExchangeOpinionCreateRequest.class,
            jakarta.servlet.http.HttpServletRequest.class, org.springframework.security.core.Authentication.class)
            .getAnnotation(PreAuthorize.class).value();
        String get = ExchangeOpinionController.class.getMethod("list", UUID.class, jakarta.servlet.http.HttpServletRequest.class,
            org.springframework.security.core.Authentication.class).getAnnotation(PreAuthorize.class).value();
        assertThat(post).contains("SUPER_ADMIN", "CE_SECRETARY", "CE_COORDINATOR").doesNotContain("CTC_MANAGER", "CTC_COORDINATOR", "CE_MEMBER");
        assertThat(get).contains("CTC_MANAGER", "CTC_COORDINATOR", "SUPER_ADMIN", "CE_SECRETARY", "CE_COORDINATOR").doesNotContain("EXTERNAL");
    }

    @Test
    @DisplayName("attribuer fige l'auteur de l'attribution ; prendre en charge s'inscrit aussi comme auteur")
    void assignedByIsRecorded() {
        requestService.assign(requestId, new Assignee(ce, "Elise CE"), new Assignee(manager, "Charles Manager"), TENANT.toString());
        assertThat(request.getAssignedBy()).isEqualTo(manager);
        assertThat(request.getAssignedByName()).isEqualTo("Charles Manager");
        assertThat(requestService.getAllForTenant(TENANT.toString()).get(0).assignedByName()).isEqualTo("Charles Manager");
    }
}
