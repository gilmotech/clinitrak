package be.clinitrak.exchange.service;

import be.clinitrak.exchange.domain.entity.ExchangeMessage;
import be.clinitrak.exchange.domain.entity.ExchangeRequest;
import be.clinitrak.exchange.domain.enums.SenderType;
import be.clinitrak.exchange.domain.repository.ExchangeMessageRepository;
import be.clinitrak.exchange.domain.repository.ExchangeRequestRepository;
import be.clinitrak.exchange.dto.ExchangeMessageResponse;
import be.clinitrak.exchange.exception.ExchangeNotFoundException;
import be.clinitrak.exchange.tenant.ExchangeTenants;
import be.clinitrak.exchange.tenant.TenantScope;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

/**
 * Service métier pour la gestion des messages dans les demandes d'échange.
 *
 * <p>Supporte la communication bidirectionnelle entre les utilisateurs internes
 * (staff hospitalier) et les utilisateurs externes (firmes, investigateurs).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ExchangeMessageService {

    private final ExchangeMessageRepository exchangeMessageRepository;
    private final ExchangeRequestRepository exchangeRequestRepository;
    private final ExchangeRequestService requestService;
    private final ExchangeTenants tenants;

    /**
     * Retourne tous les messages d'une demande d'échange pour un tenant, triés chronologiquement.
     *
     * @param requestId UUID de la demande d'échange
     * @param tenantId  identifiant du tenant
     * @return liste de messages triés par date d'envoi croissante
     */
    @Transactional(readOnly = true)
    public List<ExchangeMessageResponse> getByRequest(UUID requestId, String tenantId) {
        return messagesOf(requestId, tenants.internal(tenantId));
    }

    private List<ExchangeMessageResponse> messagesOf(UUID requestId, TenantScope scope) {
        return exchangeMessageRepository
            .findByRequest_IdAndTenantIdInAndDeletedFalseOrderBySentAtAsc(requestId, scope.acceptedIds())
            .stream()
            .map(this::toResponse)
            .toList();
    }

    /**
     * Messages d'une demande, pour son propriétaire externe uniquement.
     *
     * @param requestId      demande
     * @param externalUserId utilisateur externe authentifié
     * @param tenantKey      tenant désigné par l'appelant (slug ou UUID)
     * @return messages chronologiques
     * @throws ExchangeException 403 si la demande appartient à un autre utilisateur externe
     */
    @Transactional(readOnly = true)
    public List<ExchangeMessageResponse> getByRequestForExternal(UUID requestId, UUID externalUserId, String tenantKey) {
        TenantScope scope = tenants.external(tenantKey);
        requestService.findAndCheckOwnership(requestId, externalUserId, scope);
        return messagesOf(requestId, scope);
    }

    /**
     * Message de l'utilisateur externe propriétaire de la demande.
     *
     * @param requestId      demande
     * @param externalUserId expéditeur authentifié
     * @param content        contenu
     * @param tenantKey      tenant désigné par l'appelant (slug ou UUID)
     * @return message créé
     * @throws ExchangeException 403 si la demande n'est pas la sienne, 409 si elle est en brouillon ou clôturée
     */
    @Transactional
    public ExchangeMessageResponse sendAsExternal(UUID requestId, UUID externalUserId, String content, String tenantKey) {
        TenantScope scope = tenants.external(tenantKey);
        requestService.findAndCheckOwnership(requestId, externalUserId, scope);
        return send(requestId, externalUserId.toString(), SenderType.EXTERNAL, content, scope);
    }

    /**
     * Envoie un message au nom du personnel interne (pas de contrôle de propriété ; tenant du jeton interne).
     * Refusé (409) tant que la demande est en brouillon et une fois acceptée ou rejetée.
     *
     * @param requestId  UUID de la demande d'échange
     * @param senderId   UUID de l'expéditeur (utilisateur interne ou ExternalUser)
     * @param senderType type d'expéditeur (INTERNAL ou EXTERNAL)
     * @param content    contenu textuel du message
     * @param tenantId   identifiant du tenant
     * @return message créé
     * @throws ExchangeNotFoundException si la demande n'existe pas
     */
    @Transactional
    public ExchangeMessageResponse sendMessage(UUID requestId, String senderId, SenderType senderType,
                                               String content, String tenantId) {
        return send(requestId, senderId, senderType, content, tenants.internal(tenantId));
    }

    private ExchangeMessageResponse send(UUID requestId, String senderId, SenderType senderType,
                                         String content, TenantScope scope) {
        ExchangeRequest request = exchangeRequestRepository
            .findByIdAndTenantIdInAndDeletedFalse(requestId, scope.acceptedIds())
            .orElseThrow(() -> new ExchangeNotFoundException("Demande d'échange", requestId));

        if (request.getStatus() == be.clinitrak.exchange.domain.enums.ExchangeStatus.DRAFT
            || request.getStatus() == be.clinitrak.exchange.domain.enums.ExchangeStatus.ACCEPTED
            || request.getStatus() == be.clinitrak.exchange.domain.enums.ExchangeStatus.REJECTED) {
            throw new be.clinitrak.exchange.exception.ExchangeException(
                "La messagerie n'est ouverte qu'une fois la demande soumise et tant qu'elle n'est pas clôturée (statut : "
                    + request.getStatus() + ")", org.springframework.http.HttpStatus.CONFLICT);
        }
        ExchangeMessage message = new ExchangeMessage();
        message.setRequest(request);
        message.setSenderId(senderId);
        message.setSenderType(senderType);
        message.setContent(content);
        message.setSentAt(LocalDateTime.now());
        message.setTenantId(scope.canonicalId());

        ExchangeMessage saved = exchangeMessageRepository.save(message);
        log.debug("Message envoyé dans la demande {} par {} ({})", requestId, senderId, senderType);

        return toResponse(saved);
    }

    /**
     * Convertit une entité {@link ExchangeMessage} en DTO de réponse.
     *
     * @param message entité message
     * @return DTO de réponse
     */
    private ExchangeMessageResponse toResponse(ExchangeMessage message) {
        LocalDateTime createdAt = message.getCreatedAt() != null
            ? LocalDateTime.ofInstant(message.getCreatedAt(), ZoneId.systemDefault())
            : null;

        return new ExchangeMessageResponse(
            message.getId(),
            message.getRequest() != null ? message.getRequest().getId() : null,
            message.getSenderId(),
            message.getSenderType(),
            message.getSenderType() != null ? message.getSenderType().getLabel() : null,
            message.getContent(),
            message.getAttachmentPath(),
            message.getSentAt(),
            message.getReadAt(),
            createdAt
        );
    }
}
