package be.clinitrak.exchange.service;

import be.clinitrak.exchange.domain.entity.ExchangeDocument;
import be.clinitrak.exchange.domain.entity.ExchangeRequest;
import be.clinitrak.exchange.domain.entity.ExternalUser;
import be.clinitrak.exchange.domain.enums.ExchangeStatus;
import be.clinitrak.exchange.domain.repository.ExchangeDocumentRepository;
import be.clinitrak.exchange.domain.repository.ExchangeRequestRepository;
import be.clinitrak.exchange.domain.repository.ExternalUserRepository;
import be.clinitrak.exchange.dto.ExchangeDocumentResponse;
import be.clinitrak.exchange.dto.ExchangeRequestCreateRequest;
import be.clinitrak.exchange.dto.ExchangeRequestResponse;
import be.clinitrak.exchange.exception.ExchangeException;
import be.clinitrak.exchange.exception.ExchangeNotFoundException;
import be.clinitrak.exchange.tenant.ExchangeTenants;
import be.clinitrak.exchange.tenant.TenantScope;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Service métier pour la gestion des demandes d'échange.
 *
 * <p>Gère le cycle de vie complet des demandes : création, soumission,
 * consultation, changement de statut et liaison avec une étude interne.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ExchangeRequestService {

    private final ExchangeRequestRepository exchangeRequestRepository;
    private final ExternalUserRepository externalUserRepository;
    private final ExchangeDocumentRepository exchangeDocumentRepository;
    private final ExchangeRequestFields requestFields;
    private final ExchangeTenants tenants;
    private final be.clinitrak.exchange.domain.repository.ExchangeRequestOpinionRepository opinions;
    private final ExchangeDestinationService destinations;

    /**
     * Transitions autorisées pour le traitement interne. DRAFT n'est jamais une cible (la soumission passe par
     * {@code submit}) ; ACCEPTED et REJECTED sont finaux.
     */
    /** Statuts dans lesquels le propriétaire externe peut encore modifier les champs configurables. */
    static final Set<ExchangeStatus> EXTERNALLY_EDITABLE = Set.of(ExchangeStatus.DRAFT, ExchangeStatus.MORE_INFO);

    static final java.util.Map<ExchangeStatus, java.util.Set<ExchangeStatus>> INTERNAL_TRANSITIONS = java.util.Map.of(
        ExchangeStatus.SUBMITTED, java.util.Set.of(ExchangeStatus.UNDER_REVIEW, ExchangeStatus.MORE_INFO, ExchangeStatus.REJECTED),
        ExchangeStatus.UNDER_REVIEW, java.util.Set.of(ExchangeStatus.ACCEPTED, ExchangeStatus.REJECTED, ExchangeStatus.MORE_INFO),
        ExchangeStatus.MORE_INFO, java.util.Set.of(ExchangeStatus.UNDER_REVIEW, ExchangeStatus.REJECTED));

    /**
     * Propriétaire interne d'une demande.
     *
     * @param userId      utilisateur d'auth-service
     * @param displayName nom affichable (jamais l'e-mail), figé à l'attribution
     */
    public record Assignee(UUID userId, String displayName) {
    }

    /**
     * Crée une nouvelle demande d'échange avec le statut DRAFT.
     *
     * @param req            données de la demande
     * @param externalUserId UUID de l'utilisateur externe
     * @param tenantKey      tenant désigné par l'appelant (slug de {@code X-Tenant-ID} ou UUID) ; la demande est
     *                       stockée sous l'UUID canonique du tenant, jamais sous le slug
     * @return demande créée
     * @throws ExchangeNotFoundException si l'utilisateur externe n'existe pas
     * @throws ExchangeException         400 si le tenant est absent, 404 s'il est inconnu, 503 si l'annuaire est indisponible
     */
    @Transactional
    public ExchangeRequestResponse create(ExchangeRequestCreateRequest req, UUID externalUserId, String tenantKey) {
        String tenantId = tenants.external(tenantKey).canonicalId();
        ExternalUser user = externalUserRepository.findById(externalUserId)
            .orElseThrow(() -> new ExchangeNotFoundException("Utilisateur externe", externalUserId));

        ExchangeRequest request = new ExchangeRequest();
        request.setExternalUser(user);
        request.setTargetModule(req.targetModule());
        request.setDestination(destinations.resolveForCreate(req.destination(), tenantId));
        request.setRequestType(req.requestType());
        request.setTitle(req.title());
        request.setDescription(req.description());
        request.setStatus(ExchangeStatus.DRAFT);
        request.setTenantId(tenantId);
        // Champs configurables : validés avec les seuls champs ouverts à l'écriture pour le rôle externe de l'appelant
        request.setCustomFields(new java.util.HashMap<>(
            requestFields.writeExternal(null, req.customFields(), tenantId, requestFields.externalRoles())));

        ExchangeRequest saved = exchangeRequestRepository.save(request);
        log.debug("Demande d'échange créée : {} pour l'utilisateur {}", saved.getId(), externalUserId);

        return toExternalResponse(saved, List.of(), tenantId);
    }

    /**
     * Soumet formellement une demande d'échange (DRAFT → SUBMITTED).
     *
     * @param id             UUID de la demande
     * @param externalUserId UUID de l'utilisateur externe (vérification de propriété)
     * @param tenantId       identifiant du tenant
     * @return demande mise à jour
     * @throws ExchangeNotFoundException si la demande n'existe pas
     * @throws ExchangeException         si la demande n'appartient pas à l'utilisateur ou n'est pas en DRAFT
     */
    @Transactional
    public ExchangeRequestResponse submit(UUID id, UUID externalUserId, String tenantKey) {
        TenantScope scope = tenants.external(tenantKey);
        ExchangeRequest request = findAndCheckOwnership(id, externalUserId, scope);

        if (request.getStatus() != ExchangeStatus.DRAFT) {
            throw new ExchangeException("Seules les demandes en DRAFT peuvent être soumises");
        }

        request.setStatus(ExchangeStatus.SUBMITTED);
        request.setSubmissionDate(LocalDateTime.now());

        ExchangeRequest saved = exchangeRequestRepository.save(request);
        log.info("Demande {} soumise par l'utilisateur {}", id, externalUserId);

        List<ExchangeDocumentResponse> docs = getDocumentResponses(saved.getId());
        return toExternalResponse(saved, docs, scope.canonicalId());
    }

    /**
     * Retourne l'historique des demandes d'un utilisateur externe pour un tenant.
     *
     * @param externalUserId UUID de l'utilisateur externe
     * @param tenantId       identifiant du tenant
     * @return liste des demandes de l'utilisateur
     */
    @Transactional(readOnly = true)
    public List<ExchangeRequestResponse> getByUser(UUID externalUserId, String tenantKey) {
        TenantScope scope = tenants.external(tenantKey);
        return exchangeRequestRepository
            .findByExternalUser_IdAndTenantIdInAndDeletedFalse(externalUserId, scope.acceptedIds())
            .stream()
            .map(r -> toExternalResponse(r, getDocumentResponses(r.getId()), scope.canonicalId()))
            .toList();
    }

    /**
     * Retourne le détail d'une demande avec ses documents et messages.
     *
     * @param id             UUID de la demande
     * @param externalUserId UUID de l'utilisateur externe (vérification de propriété)
     * @param tenantId       identifiant du tenant
     * @return demande détaillée
     * @throws ExchangeNotFoundException si la demande n'existe pas
     * @throws ExchangeException         si la demande n'appartient pas à l'utilisateur
     */
    @Transactional(readOnly = true)
    public ExchangeRequestResponse getById(UUID id, UUID externalUserId, String tenantKey) {
        TenantScope scope = tenants.external(tenantKey);
        ExchangeRequest request = findAndCheckOwnership(id, externalUserId, scope);
        List<ExchangeDocumentResponse> docs = getDocumentResponses(request.getId());
        return toExternalResponse(request, docs, scope.canonicalId());
    }

    /**
     * Champs configurables d'une demande, tels que visibles par l'externe propriétaire.
     *
     * @param id             UUID de la demande
     * @param externalUserId UUID de l'utilisateur externe (vérification de propriété)
     * @param tenantId       identifiant du tenant
     * @return valeurs lisibles par le rôle externe de l'appelant
     */
    @Transactional(readOnly = true)
    public Map<String, Object> getCustomFieldsAsExternal(UUID id, UUID externalUserId, String tenantKey) {
        TenantScope scope = tenants.external(tenantKey);
        ExchangeRequest request = findAndCheckOwnership(id, externalUserId, scope);
        return requestFields.readExternal(request.getCustomFields(), scope.canonicalId(), requestFields.externalRoles());
    }

    /**
     * Modifie les champs configurables d'une demande par son propriétaire externe. Seuls les champs explicitement
     * ouverts à l'écriture pour son rôle sont acceptés ; la demande doit être modifiable (brouillon ou information
     * complémentaire demandée).
     *
     * @param id             UUID de la demande
     * @param externalUserId UUID de l'utilisateur externe (vérification de propriété)
     * @param tenantId       identifiant du tenant
     * @param submitted      valeurs soumises (une clé à null supprime la valeur)
     * @return valeurs lisibles après modification
     * @throws ExchangeException 403 si la demande n'appartient pas à l'appelant, 409 si elle n'est plus modifiable
     */
    @Transactional
    public Map<String, Object> updateCustomFieldsAsExternal(UUID id, UUID externalUserId, String tenantKey,
                                                            Map<String, Object> submitted) {
        TenantScope scope = tenants.external(tenantKey);
        String tenantId = scope.canonicalId();
        ExchangeRequest request = findAndCheckOwnership(id, externalUserId, scope);
        if (!EXTERNALLY_EDITABLE.contains(request.getStatus())) {
            throw new ExchangeException("Cette demande n'est plus modifiable dans son état actuel",
                org.springframework.http.HttpStatus.CONFLICT);
        }
        Set<String> roles = requestFields.externalRoles();
        request.setCustomFields(new java.util.HashMap<>(
            requestFields.writeExternal(request.getCustomFields(), submitted, tenantId, roles)));
        ExchangeRequest saved = exchangeRequestRepository.save(request);
        return requestFields.readExternal(saved.getCustomFields(), tenantId, roles);
    }

    /**
     * Retourne toutes les demandes d'un tenant (vue interne).
     *
     * @param tenantId identifiant du tenant
     * @return liste de toutes les demandes du tenant
     */
    @Transactional(readOnly = true)
    public List<ExchangeRequestResponse> getAllForTenant(String tenantId) {
        return exchangeRequestRepository
            .findByTenantIdInAndDeletedFalse(tenants.internal(tenantId).acceptedIds())
            .stream()
            .map(r -> toInternalResponse(r, getDocumentResponses(r.getId())))
            .toList();
    }

    /**
     * Met à jour le statut d'une demande (réservé aux utilisateurs internes), sans changer son propriétaire.
     *
     * @param id       UUID de la demande
     * @param status   nouveau statut
     * @param tenantId identifiant du tenant
     * @return demande mise à jour
     * @throws ExchangeNotFoundException si la demande n'existe pas
     */
    @Transactional
    public ExchangeRequestResponse updateStatus(UUID id, ExchangeStatus status, String tenantId) {
        return updateStatus(id, status, tenantId, null);
    }

    /**
     * Met à jour le statut d'une demande. Lors de la prise en charge (SUBMITTED → UNDER_REVIEW, ou reprise d'une demande
     * sans propriétaire), l'appelant devient propriétaire de la demande.
     *
     * @param id       UUID de la demande
     * @param status   nouveau statut
     * @param tenantId identifiant du tenant
     * @param takeOver appelant à inscrire comme propriétaire lors d'une prise en charge ; null pour ne rien changer
     * @return demande mise à jour
     * @throws ExchangeNotFoundException si la demande n'existe pas
     * @throws ExchangeException         409 si la transition est interdite
     */
    @Transactional
    public ExchangeRequestResponse updateStatus(UUID id, ExchangeStatus status, String tenantId, Assignee takeOver) {
        ExchangeRequest request = exchangeRequestRepository
            .findByIdAndTenantIdInAndDeletedFalse(id, tenants.internal(tenantId).acceptedIds())
            .orElseThrow(() -> new ExchangeNotFoundException("Demande d'échange", id));

        java.util.Set<ExchangeStatus> allowed = INTERNAL_TRANSITIONS.getOrDefault(request.getStatus(), java.util.Set.of());
        if (!allowed.contains(status)) {
            throw new ExchangeException("Transition interdite : " + request.getStatus() + " → " + status
                + (allowed.isEmpty() ? " (statut final ou brouillon non traitable)" : " (autorisées : " + allowed + ")"),
                org.springframework.http.HttpStatus.CONFLICT);
        }
        boolean takingOver = takeOver != null && status == ExchangeStatus.UNDER_REVIEW
            && (request.getStatus() == ExchangeStatus.SUBMITTED || request.getAssignedTo() == null);
        request.setStatus(status);
        if (takingOver) {
            request.setAssignedTo(takeOver.userId());
            request.setAssignedToName(takeOver.displayName());
            request.setAssignedBy(takeOver.userId());
            request.setAssignedByName(takeOver.displayName());
        }
        ExchangeRequest saved = exchangeRequestRepository.save(request);
        log.info("Statut de la demande {} mis à jour : {}", id, status);

        List<ExchangeDocumentResponse> docs = getDocumentResponses(saved.getId());
        return toInternalResponse(saved, docs);
    }

    /**
     * Attribue (ou réattribue) une demande soumise à un utilisateur interne déjà validé par l'appelant.
     *
     * @param id       UUID de la demande
     * @param assignee nouveau propriétaire
     * @param assignedBy auteur de l'attribution (prévenu des avis du CE) ; peut être null
     * @param tenantId identifiant du tenant
     * @return demande mise à jour
     * @throws ExchangeNotFoundException si la demande n'existe pas
     * @throws ExchangeException         409 si la demande est encore en brouillon
     */
    @Transactional
    public ExchangeRequestResponse assign(UUID id, Assignee assignee, Assignee assignedBy, String tenantId) {
        ExchangeRequest request = exchangeRequestRepository
            .findByIdAndTenantIdInAndDeletedFalse(id, tenants.internal(tenantId).acceptedIds())
            .orElseThrow(() -> new ExchangeNotFoundException("Demande d'échange", id));
        if (request.getStatus() == ExchangeStatus.DRAFT) {
            throw new ExchangeException("Une demande en brouillon ne peut pas être attribuée",
                org.springframework.http.HttpStatus.CONFLICT);
        }
        request.setAssignedTo(assignee.userId());
        request.setAssignedToName(assignee.displayName());
        request.setAssignedBy(assignedBy == null ? null : assignedBy.userId());
        request.setAssignedByName(assignedBy == null ? null : assignedBy.displayName());
        ExchangeRequest saved = exchangeRequestRepository.save(request);
        log.info("Demande {} attribuée à l'utilisateur {}", id, assignee.userId());
        return toInternalResponse(saved, getDocumentResponses(saved.getId()));
    }

    /**
     * Vue d'un utilisateur interne à accès restreint : la file commune de chaque destination dont un de ses rôles est destinataire
     * (demandes soumises, hors brouillons) et, pour les autres destinations, uniquement les demandes qui lui sont attribuées.
     *
     * @param tenantId identifiant du tenant
     * @param userId   utilisateur
     * @param roles    ses rôles (préfixe {@code ROLE_})
     * @return demandes visibles par lui
     */
    @Transactional(readOnly = true)
    public List<ExchangeRequestResponse> getVisibleToQueue(String tenantId, UUID userId, Set<String> roles) {
        TenantScope scope = tenants.internal(tenantId);
        Map<String, Set<String>> queues = destinations.rolesByCode(scope.canonicalId());
        return exchangeRequestRepository
            .findByTenantIdInAndDeletedFalse(scope.acceptedIds())
            .stream()
            .filter(r -> canSee(r, userId, roles, queues))
            .map(r -> toInternalResponse(r, getDocumentResponses(r.getId())))
            .toList();
    }

    /** Rôles à accès complet à toutes les destinations (lecture, messagerie, traitement). */
    public static final Set<String> FULL_ACCESS = Set.of("ROLE_CTC_MANAGER", "ROLE_CTC_COORDINATOR", "ROLE_SUPER_ADMIN", "ROLE_CE_MEMBER");
    /** Rôles qui peuvent (ré)attribuer une demande. */
    static final Set<String> ASSIGNERS = Set.of("ROLE_CTC_MANAGER", "ROLE_CTC_COORDINATOR", "ROLE_SUPER_ADMIN");

    /**
     * Ajoute à des demandes de la vue interne les droits de l'appelant (affichage des boutons) : {@code canProcess}, {@code canOpine},
     * {@code canAssign}. Les droits réels restent contrôlés par chaque endpoint.
     *
     * @param responses demandes de la vue interne
     * @param tenantId  identifiant du tenant
     * @param userId    appelant (peut être nul)
     * @param roles     rôles de l'appelant
     * @return les mêmes demandes avec leurs droits
     */
    @Transactional(readOnly = true)
    public List<ExchangeRequestResponse> withPermissions(List<ExchangeRequestResponse> responses, String tenantId, UUID userId, Set<String> roles) {
        Map<String, Set<String>> queues = destinations.rolesByCode(tenants.internal(tenantId).canonicalId());
        boolean full = roles.stream().anyMatch(FULL_ACCESS::contains);
        boolean assigner = roles.stream().anyMatch(ASSIGNERS::contains);
        boolean opinionRole = roles.stream().anyMatch(ExchangeOpinionService.OPINION_ROLES::contains);
        boolean superAdmin = roles.contains("ROLE_SUPER_ADMIN");
        return responses.stream().map(r -> {
            boolean submitted = r.status() != ExchangeStatus.DRAFT;
            boolean inQueue = submitted && !java.util.Collections.disjoint(queues.getOrDefault(r.destination(), Set.of()), roles);
            boolean process = submitted && (full || inQueue);
            boolean visible = full || inQueue || (userId != null && userId.equals(r.assignedTo()));
            boolean opine = opinionRole && (superAdmin || visible) && !ExchangeOpinionService.CLOSED_FOR_OPINIONS.contains(r.status());
            return r.withPermissions(process, opine, submitted && assigner);
        }).toList();
    }

    /** @see #withPermissions(List, String, UUID, Set) */
    public ExchangeRequestResponse withPermissions(ExchangeRequestResponse response, String tenantId, UUID userId, Set<String> roles) {
        return withPermissions(List.of(response), tenantId, userId, roles).get(0);
    }

    /** La demande est dans la file commune de l'appelant : soumise, et destination dont un de ses rôles est destinataire. */
    static boolean inQueue(ExchangeRequest r, Set<String> roles, Map<String, Set<String>> queues) {
        return r.getStatus() != ExchangeStatus.DRAFT
            && !java.util.Collections.disjoint(queues.getOrDefault(r.getDestination(), Set.of()), roles);
    }

    /** Un utilisateur restreint voit la file de ses destinations et ce qui lui est attribué. */
    static boolean canSee(ExchangeRequest r, UUID userId, Set<String> roles, Map<String, Set<String>> queues) {
        return inQueue(r, roles, queues) || (userId != null && userId.equals(r.getAssignedTo()));
    }

    /**
     * Exige que la demande soit visible de l'utilisateur restreint (file de sa destination ou attribuée à lui). Sinon : 404.
     *
     * @param id       demande
     * @param tenantId identifiant du tenant
     * @param userId   utilisateur
     * @param roles    ses rôles
     * @throws ExchangeNotFoundException si la demande n'existe pas ou ne lui est pas visible
     */
    @Transactional(readOnly = true)
    public void requireQueueAccess(UUID id, String tenantId, UUID userId, Set<String> roles) {
        TenantScope scope = tenants.internal(tenantId);
        Map<String, Set<String>> queues = destinations.rolesByCode(scope.canonicalId());
        boolean visible = exchangeRequestRepository
            .findByIdAndTenantIdInAndDeletedFalse(id, scope.acceptedIds())
            .map(r -> canSee(r, userId, roles, queues))
            .orElse(false);
        if (!visible) {
            throw new ExchangeNotFoundException("Demande d'échange", id);
        }
    }

    /**
     * Exige que l'utilisateur restreint puisse <b>traiter</b> la demande (statut, lien à une étude) : seulement dans la file de sa
     * destination. Une demande d'une autre destination qui lui est attribuée reste en lecture, messagerie et avis : 403 ; si elle
     * ne lui est pas visible : 404.
     *
     * @param id       demande
     * @param tenantId identifiant du tenant
     * @param userId   utilisateur
     * @param roles    ses rôles
     * @throws ExchangeNotFoundException si la demande n'existe pas ou ne lui est pas visible
     * @throws ExchangeException         403 si elle n'est pas dans la file de ses destinations
     */
    @Transactional(readOnly = true)
    public void requireQueueProcessing(UUID id, String tenantId, UUID userId, Set<String> roles) {
        TenantScope scope = tenants.internal(tenantId);
        Map<String, Set<String>> queues = destinations.rolesByCode(scope.canonicalId());
        ExchangeRequest r = exchangeRequestRepository
            .findByIdAndTenantIdInAndDeletedFalse(id, scope.acceptedIds())
            .filter(x -> canSee(x, userId, roles, queues))
            .orElseThrow(() -> new ExchangeNotFoundException("Demande d'échange", id));
        if (!inQueue(r, roles, queues)) {
            throw new ExchangeException("Cette demande est adressée à une autre destination : lecture, messagerie et avis "
                + "seulement, pas de traitement", org.springframework.http.HttpStatus.FORBIDDEN);
        }
    }

    /**
     * Lie une demande d'échange à une étude interne (après acceptation).
     *
     * @param id             UUID de la demande
     * @param internalStudyId identifiant de l'étude dans le study-service
     * @param tenantId       identifiant du tenant
     * @return demande mise à jour avec l'identifiant de l'étude
     * @throws ExchangeNotFoundException si la demande n'existe pas
     */
    @Transactional
    public ExchangeRequestResponse linkStudy(UUID id, String internalStudyId, String tenantId) {
        ExchangeRequest request = exchangeRequestRepository
            .findByIdAndTenantIdInAndDeletedFalse(id, tenants.internal(tenantId).acceptedIds())
            .orElseThrow(() -> new ExchangeNotFoundException("Demande d'échange", id));

        if (request.getStatus() != ExchangeStatus.ACCEPTED) {
            throw new ExchangeException("Une demande ne peut être liée à une étude qu'une fois acceptée",
                org.springframework.http.HttpStatus.CONFLICT);
        }
        request.setInternalStudyId(internalStudyId);
        ExchangeRequest saved = exchangeRequestRepository.save(request);
        log.info("Étude {} liée à la demande {}", internalStudyId, id);

        List<ExchangeDocumentResponse> docs = getDocumentResponses(saved.getId());
        return toInternalResponse(saved, docs);
    }

    /**
     * Vérifie qu'une demande appartient bien à l'utilisateur externe donné, dans le tenant qu'il désigne.
     *
     * @param id             UUID de la demande
     * @param externalUserId UUID de l'utilisateur externe
     * @param tenantKey      tenant désigné par l'appelant (slug ou UUID)
     * @return demande trouvée
     * @throws ExchangeNotFoundException si la demande n'existe pas dans ce tenant
     * @throws ExchangeException         si la demande n'appartient pas à l'utilisateur
     */
    ExchangeRequest findAndCheckOwnership(UUID id, UUID externalUserId, String tenantKey) {
        return findAndCheckOwnership(id, externalUserId, tenants.external(tenantKey));
    }

    ExchangeRequest findAndCheckOwnership(UUID id, UUID externalUserId, TenantScope scope) {
        ExchangeRequest request = exchangeRequestRepository
            .findByIdAndTenantIdInAndDeletedFalse(id, scope.acceptedIds())
            .orElseThrow(() -> new ExchangeNotFoundException("Demande d'échange", id));

        if (!request.getExternalUser().getId().equals(externalUserId)) {
            throw new ExchangeException("Cette demande ne vous appartient pas", org.springframework.http.HttpStatus.FORBIDDEN);
        }

        return request;
    }

    /**
     * Retourne la liste des documents d'une demande sous forme de DTOs.
     *
     * @param requestId UUID de la demande
     * @return liste de DTOs de documents
     */
    private List<ExchangeDocumentResponse> getDocumentResponses(UUID requestId) {
        return exchangeDocumentRepository.findByRequest_IdAndDeletedFalse(requestId)
            .stream()
            .map(this::toDocumentResponse)
            .toList();
    }

    /**
     * Convertit une entité {@link ExchangeRequest} en DTO de réponse.
     *
     * @param request   entité demande
     * @param documents liste de DTOs de documents attachés
     * @return DTO de réponse
     */
    private ExchangeRequestResponse toExternalResponse(ExchangeRequest request, List<ExchangeDocumentResponse> documents,
                                                       String tenantId) {
        return toResponse(request, documents,
            requestFields.readExternal(request.getCustomFields(), tenantId, requestFields.externalRoles()), false);
    }

    private ExchangeRequestResponse toInternalResponse(ExchangeRequest request, List<ExchangeDocumentResponse> documents) {
        return toResponse(request, documents, requestFields.readInternal(request.getCustomFields()), true);
    }

    private ExchangeRequestResponse toResponse(ExchangeRequest request, List<ExchangeDocumentResponse> documents,
                                               Map<String, Object> visibleCustomFields, boolean internal) {
        long count = request.getId() == null ? 0L : opinions.countByRequest_IdAndDeletedFalse(request.getId());
        java.util.Optional<be.clinitrak.exchange.domain.entity.ExchangeRequestOpinion> latest = internal && count > 0
            ? opinions.findFirstByRequest_IdAndDeletedFalseOrderByCreatedAtDesc(request.getId()) : java.util.Optional.empty();
        ExternalUser user = request.getExternalUser();
        String userName = user != null
            ? user.getFirstName() + " " + user.getLastName()
            : null;
        UUID userId = user != null ? user.getId() : null;

        return new ExchangeRequestResponse(
            request.getId(),
            userId,
            userName,
            request.getTargetModule(),
            request.getTargetModule() != null ? request.getTargetModule().getLabel() : null,
            request.getRequestType(),
            request.getRequestType() != null ? request.getRequestType().getLabel() : null,
            request.getTitle(),
            request.getDescription(),
            request.getSubmissionDate(),
            request.getStatus(),
            request.getStatus() != null ? request.getStatus().getLabel() : null,
            request.getInternalStudyId(),
            documents,
            request.getCreatedAt() != null
                ? LocalDateTime.ofInstant(request.getCreatedAt(), java.time.ZoneId.systemDefault())
                : null,
            visibleCustomFields,
            // Le demandeur externe ne voit que le nom du propriétaire, pas l'identifiant d'un compte interne
            internal ? request.getAssignedTo() : null,
            request.getAssignedToName(),
            // Vue externe : jamais l'auteur de l'attribution, ni le sens ou le texte des avis, seulement qu'un avis existe
            internal ? request.getAssignedBy() : null,
            internal ? request.getAssignedByName() : null,
            internal ? latest.map(o -> o.getVerdict()).orElse(null) : null,
            internal ? count : 0L,
            count > 0,
            request.getDestination(),
            destinations.labelOf(request.getTenantId(), request.getDestination()),
            false, false, false
        );
    }

    /**
     * Convertit une entité {@link ExchangeDocument} en DTO de réponse.
     *
     * @param doc entité document
     * @return DTO de réponse
     */
    private ExchangeDocumentResponse toDocumentResponse(ExchangeDocument doc) {
        return new ExchangeDocumentResponse(
            doc.getId(),
            doc.getFileName(),
            doc.getFileSize(),
            doc.getMimeType(),
            doc.getUploadedAt()
        );
    }
}
