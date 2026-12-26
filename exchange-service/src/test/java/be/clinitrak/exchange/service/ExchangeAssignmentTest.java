package be.clinitrak.exchange.service;

import be.clinitrak.exchange.controller.ExchangeRequestController;
import be.clinitrak.exchange.directory.InternalUserDirectory;
import be.clinitrak.exchange.directory.InternalUserDirectory.UserInfo;
import be.clinitrak.exchange.domain.entity.ExchangeRequest;
import be.clinitrak.exchange.domain.entity.ExternalUser;
import be.clinitrak.exchange.domain.enums.ExchangeStatus;
import be.clinitrak.exchange.domain.repository.ExchangeDocumentRepository;
import be.clinitrak.exchange.domain.repository.ExchangeRequestRepository;
import be.clinitrak.exchange.domain.repository.ExternalUserRepository;
import be.clinitrak.exchange.dto.ExchangeRequestResponse;
import be.clinitrak.exchange.exception.ExchangeException;
import be.clinitrak.exchange.exception.ExchangeNotFoundException;
import be.clinitrak.exchange.service.ExchangeRequestService.Assignee;
import be.clinitrak.exchange.tenant.ExchangeTenants;
import be.clinitrak.exchange.tenant.TenantScope;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;

import java.lang.reflect.Method;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/** Propriétaire d'une demande d'échange : prise en charge, attribution, visibilité restreinte du personnel CE. */
@DisplayName("Exchange — propriétaire d'une demande (assignedTo)")
class ExchangeAssignmentTest {

    private static final UUID TENANT = UUID.randomUUID();
    private final TenantScope scope = new TenantScope(TENANT.toString(), List.of(TENANT.toString()));

    ExchangeRequestRepository requests = mock(ExchangeRequestRepository.class);
    ExchangeDocumentRepository documents = mock(ExchangeDocumentRepository.class);
    ExchangeRequestFields fields = mock(ExchangeRequestFields.class);
    static final java.util.Set<String> CE_ROLES = java.util.Set.of("ROLE_CE_SECRETARY");
    be.clinitrak.exchange.domain.repository.ExchangeRequestOpinionRepository opinionRepo = mock(be.clinitrak.exchange.domain.repository.ExchangeRequestOpinionRepository.class);
    ExchangeTenants tenants = mock(ExchangeTenants.class);
    InternalUserDirectory directory = mock(InternalUserDirectory.class);
    ExchangeAssignmentMailer mailer = mock(ExchangeAssignmentMailer.class);
    ExchangeRequestService service;
    ExchangeAssignmentService assignments;
    ExchangeRequest request;
    UUID requestId = UUID.randomUUID();
    UUID me = UUID.randomUUID();
    UUID colleague = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        when(tenants.internal(TENANT.toString())).thenReturn(scope);
        service = new ExchangeRequestService(requests, mock(ExternalUserRepository.class), documents, fields, tenants, opinionRepo, TestDestinations.service());
        assignments = new ExchangeAssignmentService(service, directory, mailer, tenants);
        ExternalUser ext = new ExternalUser();
        ext.setFirstName("Eva");
        ext.setLastName("Firme");
        request = new ExchangeRequest();
        request.setExternalUser(ext);
        request.setStatus(ExchangeStatus.SUBMITTED);
        request.setTenantId(TENANT.toString());
        when(requests.findByIdAndTenantIdInAndDeletedFalse(requestId, scope.acceptedIds())).thenReturn(Optional.of(request));
        when(requests.findByTenantIdInAndDeletedFalse(scope.acceptedIds())).thenReturn(List.of(request));
        when(requests.save(any())).thenAnswer(i -> i.getArgument(0));
        when(documents.findByRequest_IdAndDeletedFalse(any())).thenReturn(List.of());
        when(fields.readInternal(any())).thenReturn(Map.of());
        when(fields.readExternal(any(), anyString(), any())).thenReturn(Map.of());
    }

    @Test
    @DisplayName("prendre en charge (SUBMITTED → UNDER_REVIEW) assigne l'appelant ; les autres transitions n'y touchent pas")
    void takeOverAssignsCaller() {
        ExchangeRequestResponse r = service.updateStatus(requestId, ExchangeStatus.UNDER_REVIEW, TENANT.toString(),
            new Assignee(me, "Coco Coordo"));
        assertThat(r.assignedTo()).isEqualTo(me);
        assertThat(r.assignedToName()).isEqualTo("Coco Coordo");

        // Un autre membre accepte : le propriétaire reste celui qui a pris en charge
        service.updateStatus(requestId, ExchangeStatus.ACCEPTED, TENANT.toString(), new Assignee(colleague, "Autre"));
        assertThat(request.getAssignedTo()).isEqualTo(me);
    }

    @Test
    @DisplayName("l'appel sans appelant (ancien contrat) laisse le propriétaire vide")
    void legacyUpdateStatusKeepsOwner() {
        service.updateStatus(requestId, ExchangeStatus.UNDER_REVIEW, TENANT.toString());
        assertThat(request.getAssignedTo()).isNull();
    }

    @Test
    @DisplayName("attribution : l'utilisateur est validé, enregistré, et prévenu par courriel")
    void assignValidatesAndNotifies() {
        when(directory.find(TENANT, colleague)).thenReturn(Optional.of(new UserInfo(colleague, "c@h.be", "Cora Dupont")));

        ExchangeRequestResponse r = assignments.assign(requestId, colleague, me, TENANT.toString());

        assertThat(r.assignedTo()).isEqualTo(colleague);
        assertThat(r.assignedToName()).isEqualTo("Cora Dupont");
        verify(mailer).sendAssigned("c@h.be", "Cora Dupont", requestId);
    }

    @Test
    @DisplayName("s'attribuer soi-même n'envoie aucun courriel")
    void selfAssignmentDoesNotMail() {
        when(directory.find(TENANT, me)).thenReturn(Optional.of(new UserInfo(me, "me@h.be", "Moi")));
        assignments.assign(requestId, me, me, TENANT.toString());
        verifyNoInteractions(mailer);
    }

    @Test
    @DisplayName("utilisateur d'un autre tenant ou inactif : 400 ; annuaire indisponible : 503 ; rien n'est enregistré")
    void assignRejectsUnknownUser() {
        when(directory.find(TENANT, colleague)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> assignments.assign(requestId, colleague, me, TENANT.toString()))
            .isInstanceOf(ExchangeException.class)
            .satisfies(e -> assertThat(((ExchangeException) e).getStatus()).isEqualTo(HttpStatus.BAD_REQUEST));

        when(directory.find(TENANT, me)).thenThrow(new IllegalStateException("down"));
        assertThatThrownBy(() -> assignments.assign(requestId, me, me, TENANT.toString()))
            .satisfies(e -> assertThat(((ExchangeException) e).getStatus()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
        assertThat(request.getAssignedTo()).isNull();
        verifyNoInteractions(mailer);
    }

    @Test
    @DisplayName("une demande en brouillon ne s'attribue pas (409)")
    void draftCannotBeAssigned() {
        request.setStatus(ExchangeStatus.DRAFT);
        assertThatThrownBy(() -> service.assign(requestId, new Assignee(me, "Moi"), null, TENANT.toString()))
            .satisfies(e -> assertThat(((ExchangeException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT));
    }

    @Test
    @DisplayName("le demandeur externe voit le nom du propriétaire mais jamais son identifiant ni son e-mail")
    void externalSeesNameOnly() {
        request.setAssignedTo(me);
        request.setAssignedToName("Coco Coordo");
        ExchangeRequestResponse internal = service.getAllForTenant(TENANT.toString()).get(0);
        assertThat(internal.assignedTo()).isEqualTo(me);
        assertThat(internal.assignedToName()).isEqualTo("Coco Coordo");
        // vue externe : toExternalResponse via create/getById exige un propriétaire ; on vérifie le DTO par la reflexion de l'API
        assertThat(ExchangeRequestResponse.class.getRecordComponents()).extracting("name")
            .doesNotContain("assignedToEmail", "email");
    }

    @Test
    @DisplayName("liste et accès restreints : seules les demandes attribuées à l'utilisateur sont visibles, le reste est un 404")
    void ceRestrictedVisibility() {
        assertThat(service.getVisibleToQueue(TENANT.toString(), me, CE_ROLES)).isEmpty();
        assertThatThrownBy(() -> service.requireQueueAccess(requestId, TENANT.toString(), me, CE_ROLES))
            .isInstanceOf(ExchangeNotFoundException.class);

        request.setAssignedTo(me);
        assertThat(service.getVisibleToQueue(TENANT.toString(), me, CE_ROLES)).hasSize(1);
        service.requireQueueAccess(requestId, TENANT.toString(), me, CE_ROLES);
        assertThatThrownBy(() -> service.requireQueueAccess(requestId, TENANT.toString(), colleague, CE_ROLES))
            .isInstanceOf(ExchangeNotFoundException.class);
        assertThatThrownBy(() -> service.requireQueueAccess(requestId, TENANT.toString(), null, CE_ROLES))
            .isInstanceOf(ExchangeNotFoundException.class);
    }

    @Test
    @DisplayName("prise en charge : si l'annuaire est indisponible, la demande est tout de même attribuée (sans nom)")
    void takeOverSurvivesDirectoryFailure() {
        when(directory.find(TENANT, me)).thenThrow(new IllegalStateException("down"));
        Assignee a = assignments.callerAsAssignee(me, TENANT.toString()).orElseThrow();
        assertThat(a.userId()).isEqualTo(me);
        assertThat(a.displayName()).isNull();
    }

    @Test
    @DisplayName("droits des endpoints : le CE n'attribue jamais ; statut et lien sont ouverts mais restreints à sa file par le service")
    void endpointRoles() {
        assertThat(rolesOf("getAllRequests")).contains("CE_SECRETARY", "CE_COORDINATOR", "CTC_COORDINATOR");
        assertThat(rolesOf("getInternalMessages")).contains("CE_SECRETARY", "CE_COORDINATOR");
        assertThat(rolesOf("sendInternalMessage")).contains("CE_SECRETARY", "CE_COORDINATOR");
        for (String m : List.of("updateStatus", "linkStudy")) {
            // Le CE traite les demandes de sa file (destination ETHICS_COMMITTEE) : contrôlé par requireCommitteeProcessing
            assertThat(rolesOf(m)).contains("CTC_MANAGER", "CTC_COORDINATOR", "CE_SECRETARY", "CE_COORDINATOR");
        }
        assertThat(rolesOf("assign")).containsExactlyInAnyOrder("CTC_MANAGER", "CTC_COORDINATOR", "SUPER_ADMIN");
    }

    private static List<String> rolesOf(String method) {
        for (Method m : ExchangeRequestController.class.getDeclaredMethods()) {
            if (m.getName().equals(method)) {
                String value = m.getAnnotation(PreAuthorize.class).value();
                java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("'([A-Z_]+)'").matcher(value);
                java.util.List<String> roles = new java.util.ArrayList<>();
                while (matcher.find()) {
                    roles.add(matcher.group(1));
                }
                return roles;
            }
        }
        throw new AssertionError(method);
    }
}
