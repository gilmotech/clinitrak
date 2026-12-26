package be.clinitrak.exchange.service;

import be.clinitrak.exchange.domain.entity.ExchangeRequest;
import be.clinitrak.exchange.domain.entity.ExternalUser;
import be.clinitrak.exchange.domain.enums.ExchangeStatus;
import be.clinitrak.exchange.domain.repository.ExchangeDocumentRepository;
import be.clinitrak.exchange.domain.repository.ExchangeRequestRepository;
import be.clinitrak.exchange.domain.repository.ExternalUserRepository;
import be.clinitrak.exchange.dto.ExchangeRequestCreateRequest;
import be.clinitrak.exchange.dto.ExchangeRequestResponse;
import be.clinitrak.exchange.domain.enums.ExchangeRequestType;
import be.clinitrak.exchange.domain.enums.TargetModule;
import be.clinitrak.exchange.exception.ExchangeException;
import be.clinitrak.exchange.module.TenantModuleDirectory;
import be.clinitrak.fields.CustomFields;
import be.clinitrak.fields.FieldDefinition;
import be.clinitrak.fields.FieldDefinitionService;
import be.clinitrak.fields.FieldException;
import be.clinitrak.fields.FieldRules;
import be.clinitrak.fields.FieldType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Champs configurables côté externe au niveau du service : propriétaire seulement, tenant de la requête, état de la
 * demande, filtrage par rôle externe dans les réponses.
 */
@DisplayName("ExchangeRequestService — champs configurables d'un externe")
class ExchangeRequestExternalFieldsServiceTest {

    static final String COMPANY = "ROLE_EXTERNAL_COMPANY";
    static final String TENANT = "saintluc";
    static final UUID TENANT_UUID = UUID.randomUUID();

    ExchangeRequestRepository requests = mock(ExchangeRequestRepository.class);
    ExternalUserRepository users = mock(ExternalUserRepository.class);
    ExchangeDocumentRepository documents = mock(ExchangeDocumentRepository.class);
    FieldDefinitionService definitions = mock(FieldDefinitionService.class);
    TenantModuleDirectory directory = mock(TenantModuleDirectory.class);
    ExchangeRequestService service;
    ExchangeRequest request;
    ExternalUser owner;
    UUID ownerId = UUID.randomUUID();
    UUID requestId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        ExchangeRequestFields fields = new ExchangeRequestFields(definitions, mock(CustomFields.class), directory);
        service = new ExchangeRequestService(requests, users, documents, fields, new be.clinitrak.exchange.tenant.ExchangeTenants(directory),
            mock(be.clinitrak.exchange.domain.repository.ExchangeRequestOpinionRepository.class), TestDestinations.service());
        TenantModuleDirectory.TenantInfo info = new TenantModuleDirectory.TenantInfo(TENANT_UUID, TENANT, List.of("EXCHANGE"));
        when(directory.infoOf(TENANT)).thenReturn(Optional.of(info));
        when(directory.infoOf("autre-hopital")).thenReturn(Optional.empty());
        when(directory.canonicalIdOf(TENANT)).thenReturn(Optional.of(TENANT_UUID.toString()));
        when(directory.canonicalIdOf(TENANT_UUID.toString())).thenReturn(Optional.of(TENANT_UUID.toString()));
        when(definitions.list(TENANT_UUID.toString(), "EXCHANGE_REQUEST")).thenReturn(List.of(
            def("ref_promoteur", Set.of(COMPANY), Set.of(COMPANY), false),
            def("secret", Set.of(COMPANY), Set.of(COMPANY), true),
            def("note_interne", Set.of("ROLE_CTC_MANAGER"), Set.of("ROLE_CTC_MANAGER"), false)));

        owner = mock(ExternalUser.class);
        when(owner.getId()).thenReturn(ownerId);
        request = new ExchangeRequest();
        request.setExternalUser(owner);
        request.setStatus(ExchangeStatus.DRAFT);
        request.setTenantId(TENANT_UUID.toString());
        request.setTitle("T");
        request.setCustomFields(new HashMap<>(Map.of("ref_promoteur", "A", "secret", "S", "note_interne", "N")));
        when(requests.findByIdAndTenantIdInAndDeletedFalse(requestId, List.of(TENANT_UUID.toString(), TENANT))).thenReturn(Optional.of(request));
        when(requests.save(any(ExchangeRequest.class))).thenAnswer(i -> i.getArgument(0));
        when(users.findById(ownerId)).thenReturn(Optional.of(owner));
        when(documents.findByRequest_IdAndDeletedFalse(any())).thenReturn(List.of());
        authenticateAs(COMPANY);
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    static void authenticateAs(String... roles) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("u", null,
            java.util.Arrays.stream(roles).map(SimpleGrantedAuthority::new).toList()));
    }

    static FieldDefinition def(String key, Set<String> read, Set<String> write, boolean sensitive) {
        return new FieldDefinition(UUID.randomUUID(), TENANT_UUID.toString(), "EXCHANGE_REQUEST", key, key, null,
            FieldType.TEXT, false, List.of(), FieldRules.NONE, 10, false, true, read, write, sensitive, 1, null);
    }

    @Test
    @DisplayName("lecture : l'externe ne voit ni le champ sensible ni le champ interne")
    void readFiltered() {
        assertThat(service.getCustomFieldsAsExternal(requestId, ownerId, TENANT)).containsOnlyKeys("ref_promoteur");
        ExchangeRequestResponse r = service.getById(requestId, ownerId, TENANT);
        assertThat(r.customFields()).containsOnlyKeys("ref_promoteur");
    }

    @Test
    @DisplayName("lecture et écriture de la demande d'un autre utilisateur : 403, sans rien enregistrer")
    void otherOwnerForbidden() {
        UUID other = UUID.randomUUID();
        assertThatThrownBy(() -> service.getCustomFieldsAsExternal(requestId, other, TENANT))
            .isInstanceOf(ExchangeException.class).extracting("status").isEqualTo(HttpStatus.FORBIDDEN);
        assertThatThrownBy(() -> service.updateCustomFieldsAsExternal(requestId, other, TENANT, Map.of("ref_promoteur", "Z")))
            .isInstanceOf(ExchangeException.class);
        verify(requests, never()).save(any());
        assertThat(request.getCustomFields()).containsEntry("ref_promoteur", "A");
    }

    @Test
    @DisplayName("tenant inconnu : 404 (jamais de repli sur le slug), rien d'enregistré")
    void otherTenantNotFound() {
        assertThatThrownBy(() -> service.getCustomFieldsAsExternal(requestId, ownerId, "autre-hopital"))
            .isInstanceOf(ExchangeException.class).extracting("status").isEqualTo(HttpStatus.NOT_FOUND);
        assertThatThrownBy(() -> service.updateCustomFieldsAsExternal(requestId, ownerId, "autre-hopital", Map.of()))
            .isInstanceOf(ExchangeException.class).extracting("status").isEqualTo(HttpStatus.NOT_FOUND);
        verify(requests, never()).save(any());
    }

    @Test
    @DisplayName("écriture par le propriétaire : champ ouvert modifié, valeurs sensible et interne intactes")
    void ownerWrites() {
        Map<String, Object> visible = service.updateCustomFieldsAsExternal(requestId, ownerId, TENANT, Map.of("ref_promoteur", "B"));

        assertThat(visible).containsOnlyKeys("ref_promoteur").containsEntry("ref_promoteur", "B");
        assertThat(request.getCustomFields()).containsEntry("ref_promoteur", "B")
            .containsEntry("secret", "S").containsEntry("note_interne", "N");
    }

    @Test
    @DisplayName("écriture d'un champ sensible ou interne : refusée (400), rien d'enregistré")
    void sensitiveAndInternalWriteRefused() {
        assertThatThrownBy(() -> service.updateCustomFieldsAsExternal(requestId, ownerId, TENANT, Map.of("secret", "pirate")))
            .isInstanceOf(FieldException.class);
        assertThatThrownBy(() -> service.updateCustomFieldsAsExternal(requestId, ownerId, TENANT, Map.of("note_interne", "pirate")))
            .isInstanceOf(FieldException.class);
        verify(requests, never()).save(any());
        assertThat(request.getCustomFields()).containsEntry("secret", "S").containsEntry("note_interne", "N");
    }

    @Test
    @DisplayName("écriture : refusée (409) une fois la demande soumise, autorisée quand un complément est demandé")
    void editableOnlyInDraftOrMoreInfo() {
        request.setStatus(ExchangeStatus.SUBMITTED);
        assertThatThrownBy(() -> service.updateCustomFieldsAsExternal(requestId, ownerId, TENANT, Map.of("ref_promoteur", "C")))
            .isInstanceOf(ExchangeException.class).extracting("status").isEqualTo(HttpStatus.CONFLICT);
        request.setStatus(ExchangeStatus.MORE_INFO);
        assertThat(service.updateCustomFieldsAsExternal(requestId, ownerId, TENANT, Map.of("ref_promoteur", "C")))
            .containsEntry("ref_promoteur", "C");
    }

    @Test
    @DisplayName("sans rôle externe reconnu : aucune valeur lue, aucune écriture")
    void noExternalRole() {
        authenticateAs("ROLE_SUPER_ADMIN");
        assertThat(service.getCustomFieldsAsExternal(requestId, ownerId, TENANT)).isEmpty();
        assertThatThrownBy(() -> service.updateCustomFieldsAsExternal(requestId, ownerId, TENANT, Map.of("ref_promoteur", "Z")))
            .isInstanceOf(FieldException.class);
    }

    @Test
    @DisplayName("création : champs validés avec le rôle externe ; champ interne refusé ; réponse filtrée")
    void createValidatesAndFilters() {
        ExchangeRequestResponse created = service.create(new ExchangeRequestCreateRequest(TargetModule.CE,
            ExchangeRequestType.NEW_STUDY, "Titre", null, Map.of("ref_promoteur", "NEW")), ownerId, TENANT);
        assertThat(created.customFields()).containsOnlyKeys("ref_promoteur").containsEntry("ref_promoteur", "NEW");

        assertThatThrownBy(() -> service.create(new ExchangeRequestCreateRequest(TargetModule.CE,
            ExchangeRequestType.NEW_STUDY, "Titre", null, Map.of("note_interne", "x")), ownerId, TENANT))
            .isInstanceOf(FieldException.class);
    }
}
