package be.clinitrak.exchange.service;

import be.clinitrak.exchange.domain.entity.ExchangeRequest;
import be.clinitrak.exchange.domain.entity.ExternalUser;
import be.clinitrak.exchange.domain.enums.ExchangeRequestType;
import be.clinitrak.exchange.domain.enums.ExchangeStatus;
import be.clinitrak.exchange.domain.enums.TargetModule;
import be.clinitrak.exchange.domain.repository.ExchangeDocumentRepository;
import be.clinitrak.exchange.domain.repository.ExchangeRequestOpinionRepository;
import be.clinitrak.exchange.domain.repository.ExchangeRequestRepository;
import be.clinitrak.exchange.domain.repository.ExternalUserRepository;
import be.clinitrak.exchange.dto.ExchangeRequestCreateRequest;
import be.clinitrak.exchange.dto.ExchangeRequestResponse;
import be.clinitrak.exchange.exception.ExchangeException;
import be.clinitrak.exchange.exception.ExchangeNotFoundException;
import be.clinitrak.exchange.directory.InternalUserDirectory;
import be.clinitrak.exchange.directory.InternalUserDirectory.Recipient;
import be.clinitrak.exchange.tenant.ExchangeTenants;
import be.clinitrak.exchange.tenant.TenantScope;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.lang.reflect.Field;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/** Destination d'une demande (CTC ou comité d'éthique) : création, visibilité et traitement par le personnel CE. */
@DisplayName("Exchange — destination CTC / comité d'éthique")
class ExchangeDestinationTest {

    private static final UUID TENANT = UUID.randomUUID();
    private final TenantScope scope = new TenantScope(TENANT.toString(), List.of(TENANT.toString()));

    ExchangeRequestRepository requests = mock(ExchangeRequestRepository.class);
    ExternalUserRepository users = mock(ExternalUserRepository.class);
    ExchangeRequestFields fields = mock(ExchangeRequestFields.class);
    ExchangeTenants tenants = mock(ExchangeTenants.class);
    ExchangeRequestService service;
    ExternalUser ext;
    UUID extId = UUID.randomUUID();
    static final java.util.Set<String> CE = java.util.Set.of("ROLE_CE_SECRETARY");
    static final java.util.Set<String> PHARMA = java.util.Set.of("ROLE_PHARMACIST");
    UUID ce = UUID.randomUUID();
    UUID otherCe = UUID.randomUUID();
    ExchangeRequest ctcRequest;
    ExchangeRequest committeeRequest;
    UUID ctcId = UUID.randomUUID();
    UUID committeeId = UUID.randomUUID();

    @BeforeEach
    void setUp() throws Exception {
        when(tenants.internal(TENANT.toString())).thenReturn(scope);
        when(tenants.external(anyString())).thenReturn(scope);
        ExchangeDocumentRepository docs = mock(ExchangeDocumentRepository.class);
        when(docs.findByRequest_IdAndDeletedFalse(any())).thenReturn(List.of());
        service = new ExchangeRequestService(requests, users, docs, fields, tenants, mock(ExchangeRequestOpinionRepository.class), TestDestinations.service());
        ext = new ExternalUser();
        ext.setFirstName("Eva");
        ext.setLastName("Firme");
        Field id = be.clinitrak.exchange.domain.entity.BaseEntity.class.getDeclaredField("id");
        id.setAccessible(true);
        id.set(ext, extId);
        when(users.findById(extId)).thenReturn(Optional.of(ext));
        ctcRequest = build(ctcId, "CTC", ExchangeStatus.SUBMITTED);
        committeeRequest = build(committeeId, "ETHICS_COMMITTEE", ExchangeStatus.SUBMITTED);
        when(requests.findByTenantIdInAndDeletedFalse(scope.acceptedIds())).thenAnswer(i -> List.of(ctcRequest, committeeRequest));
        when(requests.findByIdAndTenantIdInAndDeletedFalse(ctcId, scope.acceptedIds())).thenReturn(Optional.of(ctcRequest));
        when(requests.findByIdAndTenantIdInAndDeletedFalse(committeeId, scope.acceptedIds())).thenReturn(Optional.of(committeeRequest));
        when(requests.save(any())).thenAnswer(i -> i.getArgument(0));
        when(fields.readInternal(any())).thenReturn(Map.of());
        when(fields.readExternal(any(), anyString(), any())).thenReturn(Map.of());
        when(fields.writeExternal(any(), any(), anyString(), any())).thenReturn(Map.of());
        when(fields.externalRoles()).thenReturn(java.util.Set.of());
    }

    private ExchangeRequest build(UUID id, String destination, ExchangeStatus status) {
        ExchangeRequest r = new ExchangeRequest();
        r.setId(id);
        r.setExternalUser(ext);
        r.setDestination(destination);
        r.setStatus(status);
        r.setTenantId(TENANT.toString());
        return r;
    }

    @Test
    @DisplayName("création : destination demandée conservée, CTC par défaut quand elle est absente")
    void createKeepsDestination() {
        ExchangeRequestResponse committee = service.create(new ExchangeRequestCreateRequest(TargetModule.CE, ExchangeRequestType.NEW_STUDY,
            "t", "d", null, "ETHICS_COMMITTEE"), extId, TENANT.toString());
        ExchangeRequestResponse legacy = service.create(new ExchangeRequestCreateRequest(TargetModule.CE, ExchangeRequestType.NEW_STUDY,
            "t", "d"), extId, TENANT.toString());

        assertThat(committee.destination()).isEqualTo("ETHICS_COMMITTEE");
        assertThat(legacy.destination()).isEqualTo("CTC");
    }

    @Test
    @DisplayName("liste du CE : toute la file du comité soumise, mais seulement ses demandes attribuées côté CTC")
    void committeeListFiltering() {
        List<ExchangeRequestResponse> list = service.getVisibleToQueue(TENANT.toString(), ce, CE);
        assertThat(list).extracting(ExchangeRequestResponse::id).containsExactly(committeeId);

        ctcRequest.setAssignedTo(ce);
        assertThat(service.getVisibleToQueue(TENANT.toString(), ce, CE)).extracting(ExchangeRequestResponse::id)
            .containsExactlyInAnyOrder(committeeId, ctcId);
        assertThat(service.getVisibleToQueue(TENANT.toString(), otherCe, CE)).extracting(ExchangeRequestResponse::id)
            .containsExactly(committeeId);
    }

    @Test
    @DisplayName("un brouillon adressé au comité n'est pas dans sa file")
    void draftNotInQueue() {
        committeeRequest.setStatus(ExchangeStatus.DRAFT);
        assertThat(service.getVisibleToQueue(TENANT.toString(), ce, CE)).isEmpty();
        assertThatThrownBy(() -> service.requireQueueAccess(committeeId, TENANT.toString(), ce, CE))
            .isInstanceOf(ExchangeNotFoundException.class);
    }

    @Test
    @DisplayName("traitement par le CE : autorisé dans sa file ; sur une demande CTC, 403 si attribuée à lui et 404 sinon")
    void committeeProcessingRules() {
        service.requireQueueProcessing(committeeId, TENANT.toString(), ce, CE);

        assertThatThrownBy(() -> service.requireQueueProcessing(ctcId, TENANT.toString(), ce, CE))
            .isInstanceOf(ExchangeNotFoundException.class);
        ctcRequest.setAssignedTo(ce);
        assertThatThrownBy(() -> service.requireQueueProcessing(ctcId, TENANT.toString(), ce, CE))
            .isInstanceOf(ExchangeException.class)
            .satisfies(e -> assertThat(((ExchangeException) e).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
        // lecture / messagerie / avis restent permis sur la demande CTC attribuée
        service.requireQueueAccess(ctcId, TENANT.toString(), ce, CE);
    }

    @Test
    @DisplayName("prendre en charge dans la file du CE assigne l'appelant ; statut, refus et lien à une étude existante suivent")
    void committeeTakesOverAndProcesses() {
        ExchangeRequestResponse taken = service.updateStatus(committeeId, ExchangeStatus.UNDER_REVIEW, TENANT.toString(),
            new ExchangeRequestService.Assignee(ce, "Elise CE"));
        assertThat(taken.assignedTo()).isEqualTo(ce);
        service.updateStatus(committeeId, ExchangeStatus.ACCEPTED, TENANT.toString());
        assertThat(service.linkStudy(committeeId, "study-1", TENANT.toString()).internalStudyId()).isEqualTo("study-1");
    }

    @Test
    @DisplayName("la destination est exposée aux deux vues et non modifiable (colonne non modifiable)")
    void destinationExposedAndImmutable() throws Exception {
        assertThat(service.getAllForTenant(TENANT.toString())).extracting(ExchangeRequestResponse::destination)
            .containsExactly("CTC", "ETHICS_COMMITTEE");
        var column = ExchangeRequest.class.getDeclaredField("destination").getAnnotation(jakarta.persistence.Column.class);
        assertThat(column.updatable()).isFalse();
    }

    @Test
    @DisplayName("file d'une autre destination : la pharmacie voit PHARMACY, pas ETHICS_COMMITTEE ; le CE ne voit pas PHARMACY")
    void queuesAreGeneric() {
        ExchangeRequest pharmacy = build(UUID.randomUUID(), "PHARMACY", ExchangeStatus.SUBMITTED);
        when(requests.findByTenantIdInAndDeletedFalse(scope.acceptedIds()))
            .thenAnswer(i -> List.of(ctcRequest, committeeRequest, pharmacy));
        assertThat(service.getVisibleToQueue(TENANT.toString(), otherCe, PHARMA)).extracting(ExchangeRequestResponse::destination)
            .containsExactly("PHARMACY");
        assertThat(service.getVisibleToQueue(TENANT.toString(), ce, CE)).extracting(ExchangeRequestResponse::destination)
            .containsExactly("ETHICS_COMMITTEE");
        pharmacy.setStatus(ExchangeStatus.DRAFT);
        assertThat(service.getVisibleToQueue(TENANT.toString(), otherCe, PHARMA)).isEmpty();
    }

    private ExchangeRequestResponse perm(UUID id, UUID user, java.util.Set<String> roles) {
        return service.withPermissions(service.getAllForTenant(TENANT.toString()), TENANT.toString(), user, roles).stream()
            .filter(r -> r.id().equals(id)).findFirst().orElseThrow();
    }

    @Test
    @DisplayName("droits calculés : le CE traite sa file mais reste en lecture sur une demande CTC (avis seulement si elle lui est attribuée)")
    void permissionsForCommittee() {
        ExchangeRequestResponse own = perm(committeeId, ce, CE);
        assertThat(own.canProcess()).isTrue();
        assertThat(own.canOpine()).isTrue();
        assertThat(own.canAssign()).isFalse();

        ExchangeRequestResponse ctc = perm(ctcId, ce, CE);
        assertThat(ctc.canProcess()).isFalse();
        assertThat(ctc.canOpine()).isFalse();

        ctcRequest.setAssignedTo(ce);
        ExchangeRequestResponse assigned = perm(ctcId, ce, CE);
        assertThat(assigned.canProcess()).isFalse();
        assertThat(assigned.canOpine()).isTrue();

        committeeRequest.setStatus(ExchangeStatus.ACCEPTED);
        assertThat(perm(committeeId, ce, CE).canOpine()).isFalse();
        assertThat(perm(committeeId, ce, CE).canProcess()).isTrue();
    }

    @Test
    @DisplayName("droits calculés : le CTC traite et attribue tout mais ne rend pas d'avis ; SUPER_ADMIN peut tout ; brouillon : ni traitement ni attribution")
    void permissionsForCtcAndAdmin() {
        java.util.Set<String> manager = java.util.Set.of("ROLE_CTC_MANAGER");
        for (UUID id : List.of(ctcId, committeeId)) {
            ExchangeRequestResponse r = perm(id, ce, manager);
            assertThat(r.canProcess()).isTrue();
            assertThat(r.canAssign()).isTrue();
            assertThat(r.canOpine()).isFalse();
        }
        ExchangeRequestResponse admin = perm(ctcId, ce, java.util.Set.of("ROLE_SUPER_ADMIN"));
        assertThat(admin.canProcess() && admin.canOpine() && admin.canAssign()).isTrue();

        ctcRequest.setStatus(ExchangeStatus.DRAFT);
        ExchangeRequestResponse draft = perm(ctcId, ce, manager);
        assertThat(draft.canProcess()).isFalse();
        assertThat(draft.canAssign()).isFalse();
    }

    @Test
    @DisplayName("droits calculés : pharmacien sur la file PHARMACY seulement ; vue externe : tous les droits à faux")
    void permissionsPharmacyAndExternal() {
        ExchangeRequest pharmacy = build(UUID.randomUUID(), "PHARMACY", ExchangeStatus.SUBMITTED);
        when(requests.findByTenantIdInAndDeletedFalse(scope.acceptedIds())).thenAnswer(i -> List.of(ctcRequest, committeeRequest, pharmacy));
        ExchangeRequestResponse mine = service.withPermissions(service.getAllForTenant(TENANT.toString()), TENANT.toString(), otherCe, PHARMA)
            .stream().filter(r -> r.id().equals(pharmacy.getId())).findFirst().orElseThrow();
        assertThat(mine.canProcess() && mine.canOpine()).isTrue();
        assertThat(perm(committeeId, otherCe, PHARMA).canProcess()).isFalse();

        when(requests.findByExternalUser_IdAndTenantIdInAndDeletedFalse(extId, scope.acceptedIds())).thenReturn(List.of(ctcRequest));
        ExchangeRequestResponse external = service.getByUser(extId, TENANT.toString()).get(0);
        assertThat(external.canProcess() || external.canOpine() || external.canAssign()).isFalse();
    }

    @Test
    @DisplayName("notification de soumission : chaque destinataire actif des rôles de la file reçoit un seul lien, même avec deux rôles ; un échec ne propage rien")
    void notifiesQueueWithoutDuplicates() {
        InternalUserDirectory directory = mock(InternalUserDirectory.class);
        ExchangeAssignmentMailer mailer = mock(ExchangeAssignmentMailer.class);
        ExchangeQueueNotifier notifier = new ExchangeQueueNotifier(directory, TestDestinations.service(), mailer);
        UUID both = UUID.randomUUID();
        when(directory.recipients(TENANT, "ROLE_CE_SECRETARY"))
            .thenReturn(List.of(new Recipient(both, "a@h.be"), new Recipient(UUID.randomUUID(), " ")));
        when(directory.recipients(TENANT, "ROLE_CE_COORDINATOR"))
            .thenReturn(List.of(new Recipient(both, "a@h.be"), new Recipient(otherCe, "b@h.be")));

        notifier.notifyNewRequest(committeeId, TENANT, "ETHICS_COMMITTEE", "Comité d'éthique");
        verify(mailer).sendQueueRequestArrived("a@h.be", committeeId, "Comité d'éthique");
        verify(mailer).sendQueueRequestArrived("b@h.be", committeeId, "Comité d'éthique");
        verifyNoMoreInteractions(mailer);

        when(directory.recipients(any(), anyString())).thenThrow(new IllegalStateException("down"));
        notifier.notifyNewRequest(committeeId, TENANT, "ETHICS_COMMITTEE", "x");   // ne lève rien
    }
}
