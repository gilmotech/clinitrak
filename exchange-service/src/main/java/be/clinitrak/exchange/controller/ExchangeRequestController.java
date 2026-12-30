package be.clinitrak.exchange.controller;

import be.clinitrak.exchange.domain.enums.ExchangeStatus;
import be.clinitrak.exchange.domain.enums.SenderType;
import be.clinitrak.exchange.dto.*;
import be.clinitrak.exchange.security.ExchangeJwtService;
import be.clinitrak.exchange.security.JwtService;
import be.clinitrak.exchange.service.ExchangeAssignmentService;
import be.clinitrak.exchange.service.ExchangeQueueNotifier;
import be.clinitrak.exchange.service.ExchangeMessageService;
import be.clinitrak.exchange.service.ExchangeRequestService;
import be.clinitrak.exchange.tenant.TenantContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Contrôleur REST pour les demandes d'échange.
 *
 * <p>Regroupe :
 * <ul>
 *   <li>Endpoints externes ({@code /requests/**}) — JWT externe requis</li>
 *   <li>Endpoints internes ({@code /internal/**}) — JWT interne requis, rôles CTC_MANAGER/CTC_COORDINATOR/SUPER_ADMIN/CE_MEMBER ;
 *       CE_SECRETARY et CE_COORDINATOR : file commune des demandes adressées au comité (traitement complet sauf création d'étude) ; pour les demandes du CTC, lecture, messagerie et avis sur celles qui leur sont attribuées</li>
 *   <li>Attribution ({@code PUT /requests/{id}/assignee}) — CTC_MANAGER, CTC_COORDINATOR, SUPER_ADMIN</li>
 * </ul>
 */
@RestController
@RequestMapping("/api/v1/exchange")
@RequiredArgsConstructor
@Tag(name = "Exchange Requests", description = "Gestion des demandes d'échange externe")
public class ExchangeRequestController {

    private static final String BEARER_PREFIX = "Bearer ";
    private static final String AUTH_HEADER = "Authorization";

    private final ExchangeRequestService exchangeRequestService;
    private final ExchangeMessageService exchangeMessageService;
    private final ExchangeJwtService exchangeJwtService;
    private final JwtService jwtService;
    private final ExchangeAssignmentService assignmentService;
    private final ExchangeQueueNotifier queueNotifier;
    private final be.clinitrak.exchange.tenant.ExchangeTenants tenantDirectory;

    // =========================================================================
    // Endpoints EXTERNES (JWT externe)
    // =========================================================================

    /**
     * Crée une nouvelle demande d'échange (statut DRAFT).
     *
     * @param req     données de la demande
     * @param request requête HTTP (pour extraire le JWT externe)
     * @return demande créée
     */
    @PostMapping("/requests")
    @Operation(summary = "Créer une demande d'échange")
    public ResponseEntity<ExchangeRequestResponse> createRequest(
        @Valid @RequestBody ExchangeRequestCreateRequest req,
        HttpServletRequest request
    ) {
        UUID externalUserId = extractExternalUserId(request);
        String tenantId = resolveTenantId(request);
        return ResponseEntity.ok(exchangeRequestService.create(req, externalUserId, tenantId));
    }

    /**
     * Retourne toutes les demandes de l'utilisateur externe connecté.
     *
     * @param request requête HTTP (pour extraire le JWT externe)
     * @return liste des demandes de l'utilisateur
     */
    @GetMapping("/requests")
    @Operation(summary = "Mes demandes d'échange")
    public ResponseEntity<List<ExchangeRequestResponse>> getMyRequests(HttpServletRequest request) {
        UUID externalUserId = extractExternalUserId(request);
        String tenantId = resolveTenantId(request);
        return ResponseEntity.ok(exchangeRequestService.getByUser(externalUserId, tenantId));
    }

    /**
     * Retourne le détail d'une demande d'échange.
     *
     * @param id      UUID de la demande
     * @param request requête HTTP (pour extraire le JWT externe)
     * @return demande détaillée
     */
    @GetMapping("/requests/{id}")
    @Operation(summary = "Détail d'une demande d'échange")
    public ResponseEntity<ExchangeRequestResponse> getRequest(@PathVariable UUID id, HttpServletRequest request) {
        UUID externalUserId = extractExternalUserId(request);
        String tenantId = resolveTenantId(request);
        return ResponseEntity.ok(exchangeRequestService.getById(id, externalUserId, tenantId));
    }

    /**
     * Soumet formellement une demande d'échange (DRAFT → SUBMITTED).
     *
     * @param id      UUID de la demande
     * @param request requête HTTP (pour extraire le JWT externe)
     * @return demande mise à jour
     */
    @PostMapping("/requests/{id}/submit")
    @Operation(summary = "Soumettre une demande d'échange")
    public ResponseEntity<ExchangeRequestResponse> submitRequest(@PathVariable UUID id, HttpServletRequest request) {
        UUID externalUserId = extractExternalUserId(request);
        String tenantId = resolveTenantId(request);
        ExchangeRequestResponse submitted = exchangeRequestService.submit(id, externalUserId, tenantId);
        queueNotifier.notifyNewRequest(submitted.id(), tenantIdsForNotification(tenantId), submitted.destination(), submitted.destinationLabel());
        return ResponseEntity.ok(submitted);
    }

    /**
     * Envoie un message dans une demande d'échange.
     *
     * @param id      UUID de la demande
     * @param req     données du message
     * @param request requête HTTP (pour extraire le JWT externe)
     * @return message créé
     */
    @PostMapping("/requests/{id}/messages")
    @Operation(summary = "Envoyer un message dans une demande")
    public ResponseEntity<ExchangeMessageResponse> sendMessage(
        @PathVariable UUID id,
        @Valid @RequestBody ExchangeMessageCreateRequest req,
        HttpServletRequest request
    ) {
        UUID externalUserId = extractExternalUserId(request);
        String tenantId = resolveTenantId(request);
        ExchangeMessageResponse response = exchangeMessageService.sendAsExternal(id, externalUserId, req.content(), tenantId);
        return ResponseEntity.ok(response);
    }

    /**
     * Retourne les messages d'une demande d'échange.
     *
     * @param id      UUID de la demande
     * @param request requête HTTP (pour extraire le tenantId)
     * @return liste des messages
     */
    @GetMapping("/requests/{id}/messages")
    @Operation(summary = "Lire les messages d'une demande")
    public ResponseEntity<List<ExchangeMessageResponse>> getMessages(@PathVariable UUID id, HttpServletRequest request) {
        String tenantId = resolveTenantId(request);
        return ResponseEntity.ok(exchangeMessageService.getByRequestForExternal(id, extractExternalUserId(request), tenantId));
    }

    // =========================================================================
    // Endpoints INTERNES (JWT interne)
    // =========================================================================

    /**
     * Retourne toutes les demandes d'un tenant (vue interne).
     *
     * @return liste de toutes les demandes du tenant
     */
    @GetMapping("/internal/requests")
    @PreAuthorize("hasAnyRole('CTC_MANAGER','CTC_COORDINATOR','SUPER_ADMIN','CE_MEMBER','CE_SECRETARY','CE_COORDINATOR','CTC_DESK','CTC_CRA','CTC_PM','CTC_COFI','PHARMACIST','INVESTIGATOR')")
    @Operation(summary = "Demandes d'échange (interne)",
        description = "CE_SECRETARY et CE_COORDINATOR : la file commune des demandes adressées au comité (destination ETHICS_COMMITTEE, "
            + "soumises) et, pour le CTC, uniquement les demandes qui leur sont attribuées")
    public ResponseEntity<List<ExchangeRequestResponse>> getAllRequests(
        org.springframework.security.core.Authentication auth, HttpServletRequest request
    ) {
        String tenantId = TenantContext.getTenantId();
        if (isQueueRestricted(auth)) {
            UUID me = callerUserId(request);
            return ResponseEntity.ok(me == null ? List.<ExchangeRequestResponse>of() : withPermissions(exchangeRequestService.getVisibleToQueue(tenantId, me, rolesOf(auth)), request, auth));
        }
        return ResponseEntity.ok(withPermissions(exchangeRequestService.getAllForTenant(tenantId), request, auth));
    }

    /**
     * Change le statut d'une demande d'échange (interne).
     *
     * @param id     UUID de la demande
     * @param body   map contenant la clé "status"
     * @return demande mise à jour
     */
    @PatchMapping("/internal/requests/{id}/status")
    @PreAuthorize("hasAnyRole('CTC_MANAGER','CTC_COORDINATOR','SUPER_ADMIN','CE_MEMBER','CE_SECRETARY','CE_COORDINATOR','CTC_DESK','CTC_CRA','CTC_PM','CTC_COFI','PHARMACIST','INVESTIGATOR')")
    @Operation(summary = "Changer le statut d'une demande (interne)",
        description = "SUBMITTED → UNDER_REVIEW (prise en charge) fait de l'appelant le propriétaire de la demande. "
            + "CE_SECRETARY et CE_COORDINATOR : uniquement pour les demandes de destination ETHICS_COMMITTEE (403 pour le CTC)")
    public ResponseEntity<ExchangeRequestResponse> updateStatus(
        @PathVariable UUID id,
        @Valid @RequestBody ExchangeStatusRequest body,
        HttpServletRequest request,
        org.springframework.security.core.Authentication auth
    ) {
        String tenantId = TenantContext.getTenantId();
        requireQueueProcessingIfRestricted(auth, request, id);
        ExchangeRequestService.Assignee caller = body.status() == ExchangeStatus.UNDER_REVIEW
            ? assignmentService.callerAsAssignee(callerUserId(request), tenantId).orElse(null)
            : null;
        return ResponseEntity.ok(withPermissions(exchangeRequestService.updateStatus(id, body.status(), tenantId, caller), request, auth));
    }

    /**
     * Attribue ou réattribue une demande à un utilisateur interne du même tenant ; l'attribué est prévenu par courriel.
     *
     * @param id      UUID de la demande
     * @param body    utilisateur attribué
     * @param request requête HTTP (identifie l'appelant)
     * @return demande mise à jour
     */
    @PutMapping("/requests/{id}/assignee")
    @PreAuthorize("hasAnyRole('CTC_MANAGER','CTC_COORDINATOR','SUPER_ADMIN')")
    @Operation(summary = "Attribuer une demande à un utilisateur interne",
        description = "400 si l'utilisateur n'est pas actif dans le même établissement, 409 si la demande est en brouillon")
    public ResponseEntity<ExchangeRequestResponse> assign(
        @PathVariable UUID id,
        @Valid @RequestBody ExchangeAssigneeRequest body,
        HttpServletRequest request,
        org.springframework.security.core.Authentication auth
    ) {
        return ResponseEntity.ok(withPermissions(
            assignmentService.assign(id, body.userId(), callerUserId(request), TenantContext.getTenantId()), request, auth));
    }

    /**
     * Lie une demande d'échange à une étude interne.
     *
     * @param id   UUID de la demande
     * @param body map contenant la clé "studyId"
     * @return demande mise à jour
     */
    @PatchMapping("/internal/requests/{id}/link-study")
    @PreAuthorize("hasAnyRole('CTC_MANAGER','CTC_COORDINATOR','SUPER_ADMIN','CE_MEMBER','CE_SECRETARY','CE_COORDINATOR','CTC_DESK','CTC_CRA','CTC_PM','CTC_COFI','PHARMACIST','INVESTIGATOR')")
    @Operation(summary = "Lier une demande à une étude existante",
        description = "Lien facultatif, sans création d'étude. CE_SECRETARY et CE_COORDINATOR : uniquement pour les demandes de destination ETHICS_COMMITTEE")
    public ResponseEntity<ExchangeRequestResponse> linkStudy(
        @PathVariable UUID id,
        @Valid @RequestBody ExchangeLinkStudyRequest body,
        HttpServletRequest request,
        org.springframework.security.core.Authentication auth
    ) {
        String tenantId = TenantContext.getTenantId();
        requireQueueProcessingIfRestricted(auth, request, id);
        return ResponseEntity.ok(withPermissions(exchangeRequestService.linkStudy(id, body.studyId(), tenantId), request, auth));
    }

    /**
     * Lit les messages d'une demande (vue interne).
     *
     * @param id demande
     * @return messages chronologiques
     */
    @GetMapping("/internal/requests/{id}/messages")
    @PreAuthorize("hasAnyRole('CTC_MANAGER','CTC_COORDINATOR','SUPER_ADMIN','CE_MEMBER','CE_SECRETARY','CE_COORDINATOR','CTC_DESK','CTC_CRA','CTC_PM','CTC_COFI','PHARMACIST','INVESTIGATOR')")
    @Operation(summary = "Messages d'une demande (interne)")
    public ResponseEntity<List<ExchangeMessageResponse>> getInternalMessages(
        @PathVariable UUID id, org.springframework.security.core.Authentication auth, HttpServletRequest request
    ) {
        requireOwnerIfRestricted(auth, request, id);
        return ResponseEntity.ok(exchangeMessageService.getByRequest(id, TenantContext.getTenantId()));
    }

    /**
     * Répond à l'utilisateur externe dans une demande soumise.
     *
     * @param id   demande
     * @param req  message
     * @param auth utilisateur interne authentifié (identifiant de l'expéditeur)
     * @return message créé
     */
    @PostMapping("/internal/requests/{id}/messages")
    @PreAuthorize("hasAnyRole('CTC_MANAGER','CTC_COORDINATOR','SUPER_ADMIN','CE_MEMBER','CE_SECRETARY','CE_COORDINATOR','CTC_DESK','CTC_CRA','CTC_PM','CTC_COFI','PHARMACIST','INVESTIGATOR')")
    @Operation(summary = "Répondre dans une demande (interne)", description = "409 si la demande est en brouillon ou clôturée")
    public ResponseEntity<ExchangeMessageResponse> sendInternalMessage(
        @PathVariable UUID id,
        @Valid @RequestBody ExchangeMessageCreateRequest req,
        org.springframework.security.core.Authentication auth,
        HttpServletRequest httpRequest
    ) {
        requireOwnerIfRestricted(auth, httpRequest, id);
        return ResponseEntity.ok(exchangeMessageService.sendMessage(id, auth.getName(), SenderType.INTERNAL,
            req.content(), TenantContext.getTenantId()));
    }

    // =========================================================================
    // Helpers
    // =========================================================================

    /** Tenant canonique (UUID) du demandeur, pour la notification du comité. */
    private UUID tenantIdsForNotification(String tenantKey) {
        return UUID.fromString(tenantDirectory.external(tenantKey).canonicalId());
    }

    /** Rôles du personnel CE à accès restreint (lecture et messagerie, demandes attribuées seulement). */
    /** Rôles à accès complet à toutes les destinations ; les autres rôles internes sont restreints à leur file. */
    private static final java.util.Set<String> FULL_ACCESS = ExchangeRequestService.FULL_ACCESS;

    private ExchangeRequestResponse withPermissions(ExchangeRequestResponse r, HttpServletRequest request,
                                                    org.springframework.security.core.Authentication auth) {
        return exchangeRequestService.withPermissions(r, TenantContext.getTenantId(), callerUserId(request), rolesOf(auth));
    }

    private List<ExchangeRequestResponse> withPermissions(List<ExchangeRequestResponse> r, HttpServletRequest request,
                                                          org.springframework.security.core.Authentication auth) {
        return exchangeRequestService.withPermissions(r, TenantContext.getTenantId(), callerUserId(request), rolesOf(auth));
    }

    private static java.util.Set<String> rolesOf(org.springframework.security.core.Authentication auth) {
        return auth.getAuthorities().stream().map(org.springframework.security.core.GrantedAuthority::getAuthority)
            .collect(java.util.stream.Collectors.toSet());
    }

    /**
     * @param auth authentification de l'appelant
     * @return vrai si l'appelant n'a aucun rôle à accès complet : il ne voit que la file de ses destinations et ce qui lui est attribué
     */
    private static boolean isQueueRestricted(org.springframework.security.core.Authentication auth) {
        return rolesOf(auth).stream().noneMatch(FULL_ACCESS::contains);
    }

    /** Un rôle restreint ne traite (statut, lien à une étude) que la file de sa destination : 404 si invisible, 403 sinon. */
    private void requireQueueProcessingIfRestricted(org.springframework.security.core.Authentication auth,
                                                    HttpServletRequest request, UUID requestId) {
        if (isQueueRestricted(auth)) {
            exchangeRequestService.requireQueueProcessing(requestId, TenantContext.getTenantId(), callerUserId(request), rolesOf(auth));
        }
    }

    /** Refuse (404) l'accès d'un rôle restreint à une demande qui n'est ni dans sa file ni attribuée à lui. */
    private void requireOwnerIfRestricted(org.springframework.security.core.Authentication auth,
                                          HttpServletRequest request, UUID requestId) {
        if (isQueueRestricted(auth)) {
            exchangeRequestService.requireQueueAccess(requestId, TenantContext.getTenantId(), callerUserId(request), rolesOf(auth));
        }
    }

    /**
     * @param request requête HTTP portant le JWT interne
     * @return identifiant (claim {@code userId}) de l'appelant interne, ou null s'il est illisible
     */
    private UUID callerUserId(HttpServletRequest request) {
        try {
            return jwtService.extractUserId(extractToken(request));
        } catch (RuntimeException e) {
            return null;
        }
    }

    /**
     * Extrait l'UUID de l'utilisateur externe depuis le JWT externe de la requête.
     *
     * @param request requête HTTP
     * @return UUID de l'utilisateur externe
     */
    private UUID extractExternalUserId(HttpServletRequest request) {
        String token = extractToken(request);
        return exchangeJwtService.extractExternalUserId(token);
    }

    /**
     * Résout le tenantId depuis le {@link TenantContext} ou le header X-Tenant-ID.
     *
     * @param request requête HTTP
     * @return identifiant du tenant
     */
    private String resolveTenantId(HttpServletRequest request) {
        String tenantId = TenantContext.getTenantId();
        if (!StringUtils.hasText(tenantId)) {
            tenantId = request.getHeader("X-Tenant-ID");
        }
        return tenantId;
    }

    /**
     * Extrait le token JWT Bearer de la requête.
     *
     * @param request requête HTTP
     * @return token JWT sans le préfixe "Bearer "
     */
    private String extractToken(HttpServletRequest request) {
        String authHeader = request.getHeader(AUTH_HEADER);
        if (StringUtils.hasText(authHeader) && authHeader.startsWith(BEARER_PREFIX)) {
            return authHeader.substring(BEARER_PREFIX.length());
        }
        return "";
    }
}
