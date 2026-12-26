package be.clinitrak.exchange.service;

import be.clinitrak.exchange.directory.InternalUserDirectory;
import be.clinitrak.exchange.domain.entity.ExchangeRequest;
import be.clinitrak.exchange.domain.entity.ExchangeRequestOpinion;
import be.clinitrak.exchange.domain.enums.ExchangeStatus;
import be.clinitrak.exchange.domain.enums.OpinionVerdict;
import be.clinitrak.exchange.domain.repository.ExchangeRequestOpinionRepository;
import be.clinitrak.exchange.domain.repository.ExchangeRequestRepository;
import be.clinitrak.exchange.dto.ExchangeOpinionResponse;
import be.clinitrak.exchange.exception.ExchangeException;
import be.clinitrak.exchange.exception.ExchangeNotFoundException;
import be.clinitrak.exchange.tenant.ExchangeTenants;
import be.clinitrak.exchange.tenant.TenantScope;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Avis officiels du comité d'éthique sur les demandes d'échange qui le concernent : file commune des demandes adressées au CE, et
 * demandes du CTC attribuées à un de ses membres.
 *
 * <p>Les avis sont immuables : chaque avis s'ajoute à l'historique. Le texte d'un avis n'est jamais journalisé.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ExchangeOpinionService {

    /** Statuts dans lesquels aucun avis ne peut être rendu : brouillon (pas encore soumise) et statuts finaux. */
    public static final Set<ExchangeStatus> CLOSED_FOR_OPINIONS =
        Set.of(ExchangeStatus.DRAFT, ExchangeStatus.ACCEPTED, ExchangeStatus.REJECTED);

    /** Rôles qui peuvent rendre un avis (sous réserve de visibilité de la demande) : SUPER_ADMIN et les rôles de file ; jamais CTC_MANAGER / CTC_COORDINATOR. */
    public static final Set<String> OPINION_ROLES = Set.of("ROLE_SUPER_ADMIN", "ROLE_CE_SECRETARY", "ROLE_CE_COORDINATOR", "ROLE_CTC_DESK",
        "ROLE_CTC_CRA", "ROLE_CTC_PM", "ROLE_CTC_COFI", "ROLE_PHARMACIST", "ROLE_INVESTIGATOR");

    private final ExchangeRequestRepository requests;
    private final ExchangeRequestOpinionRepository opinions;
    private final ExchangeTenants tenants;
    private final ExchangeAssignmentService assignments;
    private final InternalUserDirectory directory;
    private final ExchangeAssignmentMailer mailer;
    private final ExchangeDestinationService destinations;

    /**
     * Enregistre un avis. Réservé au propriétaire de la demande (membre du CE) ou, avec {@code anyRequest}, à un SUPER_ADMIN.
     *
     * @param requestId  demande
     * @param verdict    sens
     * @param comment    motivation
     * @param callerId   auteur (claim {@code userId})
     * @param anyRequest vrai pour un SUPER_ADMIN (pas de contrôle de propriété)
     * @param roles      rôles de l'appelant (file de sa destination)
     * @param tenantId   tenant du jeton
     * @return l'avis créé
     * @throws ExchangeNotFoundException si la demande n'existe pas ou n'est pas attribuée à l'appelant
     * @throws ExchangeException         409 si la demande est en brouillon ou déjà acceptée / rejetée
     */
    @Transactional
    public ExchangeOpinionResponse create(UUID requestId, OpinionVerdict verdict, String comment, UUID callerId,
                                          boolean anyRequest, Set<String> roles, String tenantId) {
        TenantScope scope = tenants.internal(tenantId);
        ExchangeRequest request = visibleRequest(requestId, callerId, anyRequest, roles, scope);
        if (CLOSED_FOR_OPINIONS.contains(request.getStatus())) {
            throw new ExchangeException("Aucun avis ne peut être rendu sur une demande en brouillon, acceptée ou rejetée (statut : "
                + request.getStatus() + ")", HttpStatus.CONFLICT);
        }
        ExchangeRequestOpinion opinion = new ExchangeRequestOpinion();
        opinion.setRequest(request);
        opinion.setTenantId(scope.canonicalId());
        opinion.setAuthorId(callerId);
        opinion.setAuthorName(assignments.callerAsAssignee(callerId, tenantId).map(a -> a.displayName()).orElse(null));
        opinion.setVerdict(verdict);
        opinion.setComment(comment);
        ExchangeRequestOpinion saved = opinions.save(opinion);
        log.info("Avis {} enregistré sur la demande {}", saved.getVerdict(), requestId);

        notifySender(request, callerId, tenantId);
        return toResponse(saved);
    }

    /**
     * Historique des avis d'une demande, du plus ancien au plus récent.
     *
     * @param requestId  demande
     * @param callerId   appelant (claim {@code userId})
     * @param anyRequest vrai pour le CTC et SUPER_ADMIN (toute demande du tenant) ; faux pour les autres (file de leur destination, ou attribuées)
     * @param roles      rôles de l'appelant
     * @param tenantId   tenant du jeton
     * @return avis
     * @throws ExchangeNotFoundException si la demande n'existe pas ou, pour le CE, n'est pas attribuée à l'appelant
     */
    @Transactional(readOnly = true)
    public List<ExchangeOpinionResponse> list(UUID requestId, UUID callerId, boolean anyRequest, Set<String> roles, String tenantId) {
        TenantScope scope = tenants.internal(tenantId);
        visibleRequest(requestId, callerId, anyRequest, roles, scope);
        return opinions.findByRequest_IdAndTenantIdInAndDeletedFalseOrderByCreatedAtAsc(requestId, scope.acceptedIds())
            .stream().map(this::toResponse).toList();
    }

    private ExchangeRequest visibleRequest(UUID requestId, UUID callerId, boolean anyRequest, Set<String> roles, TenantScope scope) {
        ExchangeRequest request = requests.findByIdAndTenantIdInAndDeletedFalse(requestId, scope.acceptedIds())
            .orElseThrow(() -> new ExchangeNotFoundException("Demande d'échange", requestId));
        if (!anyRequest && !ExchangeRequestService.canSee(request, callerId, roles, destinations.rolesByCode(scope.canonicalId()))) {
            throw new ExchangeNotFoundException("Demande d'échange", requestId);
        }
        return request;
    }

    /** Prévient, au mieux, le responsable qui a transmis la demande (jamais en cas d'auto-avis, jamais d'échec propagé). */
    private void notifySender(ExchangeRequest request, UUID authorId, String tenantId) {
        UUID sender = request.getAssignedBy();
        if (sender == null || sender.equals(authorId)) {
            return;
        }
        try {
            UUID tenant = UUID.fromString(tenants.internal(tenantId).canonicalId());
            directory.find(tenant, sender).ifPresent(u -> {
                if (u.email() != null && !u.email().isBlank()) {
                    mailer.sendOpinionReceived(u.email(), u.displayName(), request.getId());
                }
            });
        } catch (RuntimeException e) {
            log.warn("Notification d'avis non envoyée ({})", e.getClass().getSimpleName());
        }
    }

    private ExchangeOpinionResponse toResponse(ExchangeRequestOpinion o) {
        LocalDateTime createdAt = o.getCreatedAt() == null ? null : LocalDateTime.ofInstant(o.getCreatedAt(), ZoneId.systemDefault());
        return new ExchangeOpinionResponse(o.getId(), o.getAuthorName(), o.getVerdict(), o.getComment(), createdAt);
    }
}
