package be.clinitrak.exchange.service;

import be.clinitrak.exchange.domain.entity.ExchangeRequest;
import be.clinitrak.exchange.domain.entity.ExternalUser;
import be.clinitrak.exchange.domain.enums.ExchangeDestination;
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
        service = new ExchangeRequestService(requests, users, docs, fields, tenants, mock(ExchangeRequestOpinionRepository.class));
        ext = new ExternalUser();
        ext.setFirstName("Eva");
        ext.setLastName("Firme");
        Field id = be.clinitrak.exchange.domain.entity.BaseEntity.class.getDeclaredField("id");
        id.setAccessible(true);
        id.set(ext, extId);
        when(users.findById(extId)).thenReturn(Optional.of(ext));
        ctcRequest = build(ctcId, ExchangeDestination.CTC, ExchangeStatus.SUBMITTED);
        committeeRequest = build(committeeId, ExchangeDestination.ETHICS_COMMITTEE, ExchangeStatus.SUBMITTED);
        when(requests.findByTenantIdInAndDeletedFalse(scope.acceptedIds())).thenAnswer(i -> List.of(ctcRequest, committeeRequest));
        when(requests.findByIdAndTenantIdInAndDeletedFalse(ctcId, scope.acceptedIds())).thenReturn(Optional.of(ctcRequest));
        when(requests.findByIdAndTenantIdInAndDeletedFalse(committeeId, scope.acceptedIds())).thenReturn(Optional.of(committeeRequest));
        when(requests.save(any())).thenAnswer(i -> i.getArgument(0));
        when(fields.readInternal(any())).thenReturn(Map.of());
        when(fields.readExternal(any(), anyString(), any())).thenReturn(Map.of());
        when(fields.writeExternal(any(), any(), anyString(), any())).thenReturn(Map.of());
        when(fields.externalRoles()).thenReturn(java.util.Set.of());
    }

    private ExchangeRequest build(UUID id, ExchangeDestination destination, ExchangeStatus status) {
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
            "t", "d", null, ExchangeDestination.ETHICS_COMMITTEE), extId, TENANT.toString());
        ExchangeRequestResponse legacy = service.create(new ExchangeRequestCreateRequest(TargetModule.CE, ExchangeRequestType.NEW_STUDY,
            "t", "d"), extId, TENANT.toString());

        assertThat(committee.destination()).isEqualTo(ExchangeDestination.ETHICS_COMMITTEE);
        assertThat(legacy.destination()).isEqualTo(ExchangeDestination.CTC);
    }

    @Test
    @DisplayName("liste du CE : toute la file du comité soumise, mais seulement ses demandes attribuées côté CTC")
    void committeeListFiltering() {
        List<ExchangeRequestResponse> list = service.getVisibleToCommittee(TENANT.toString(), ce);
        assertThat(list).extracting(ExchangeRequestResponse::id).containsExactly(committeeId);

        ctcRequest.setAssignedTo(ce);
        assertThat(service.getVisibleToCommittee(TENANT.toString(), ce)).extracting(ExchangeRequestResponse::id)
            .containsExactlyInAnyOrder(committeeId, ctcId);
        assertThat(service.getVisibleToCommittee(TENANT.toString(), otherCe)).extracting(ExchangeRequestResponse::id)
            .containsExactly(committeeId);
    }

    @Test
    @DisplayName("un brouillon adressé au comité n'est pas dans sa file")
    void draftNotInQueue() {
        committeeRequest.setStatus(ExchangeStatus.DRAFT);
        assertThat(service.getVisibleToCommittee(TENANT.toString(), ce)).isEmpty();
        assertThatThrownBy(() -> service.requireCommitteeAccess(committeeId, TENANT.toString(), ce))
            .isInstanceOf(ExchangeNotFoundException.class);
    }

    @Test
    @DisplayName("traitement par le CE : autorisé dans sa file ; sur une demande CTC, 403 si attribuée à lui et 404 sinon")
    void committeeProcessingRules() {
        service.requireCommitteeProcessing(committeeId, TENANT.toString(), ce);

        assertThatThrownBy(() -> service.requireCommitteeProcessing(ctcId, TENANT.toString(), ce))
            .isInstanceOf(ExchangeNotFoundException.class);
        ctcRequest.setAssignedTo(ce);
        assertThatThrownBy(() -> service.requireCommitteeProcessing(ctcId, TENANT.toString(), ce))
            .isInstanceOf(ExchangeException.class)
            .satisfies(e -> assertThat(((ExchangeException) e).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
        // lecture / messagerie / avis restent permis sur la demande CTC attribuée
        service.requireCommitteeAccess(ctcId, TENANT.toString(), ce);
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
            .containsExactly(ExchangeDestination.CTC, ExchangeDestination.ETHICS_COMMITTEE);
        var column = ExchangeRequest.class.getDeclaredField("destination").getAnnotation(jakarta.persistence.Column.class);
        assertThat(column.updatable()).isFalse();
    }

    @Test
    @DisplayName("notification de soumission : chaque secrétaire CE actif reçoit un lien, un échec de l'annuaire ne propage rien")
    void notifiesSecretaries() {
        InternalUserDirectory directory = mock(InternalUserDirectory.class);
        ExchangeAssignmentMailer mailer = mock(ExchangeAssignmentMailer.class);
        ExchangeCommitteeNotifier notifier = new ExchangeCommitteeNotifier(directory, mailer);
        when(directory.recipients(TENANT, "ROLE_CE_SECRETARY"))
            .thenReturn(List.of(new Recipient(ce, "a@h.be"), new Recipient(otherCe, "b@h.be"), new Recipient(UUID.randomUUID(), " ")));

        notifier.notifyNewRequest(committeeId, TENANT);
        verify(mailer).sendCommitteeRequestArrived("a@h.be", committeeId);
        verify(mailer).sendCommitteeRequestArrived("b@h.be", committeeId);
        verifyNoMoreInteractions(mailer);

        when(directory.recipients(TENANT, "ROLE_CE_SECRETARY")).thenThrow(new IllegalStateException("down"));
        notifier.notifyNewRequest(committeeId, TENANT);   // ne lève rien
    }
}
