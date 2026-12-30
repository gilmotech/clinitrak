package be.clinitrak.exchange.service;

import be.clinitrak.exchange.directory.InternalUserDirectory;
import be.clinitrak.exchange.directory.InternalUserDirectory.UserInfo;
import be.clinitrak.exchange.dto.ExchangeRequestResponse;
import be.clinitrak.exchange.exception.ExchangeException;
import be.clinitrak.exchange.service.ExchangeRequestService.Assignee;
import be.clinitrak.exchange.tenant.ExchangeTenants;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.Optional;
import java.util.UUID;

/**
 * Attribution des demandes d'échange au personnel interne : validation de l'utilisateur (actif, même tenant) auprès
 * d'auth-service, enregistrement, puis notification par courriel de l'attribué.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ExchangeAssignmentService {

    private final ExchangeRequestService requests;
    private final InternalUserDirectory directory;
    private final ExchangeAssignmentMailer mailer;
    private final ExchangeTenants tenants;

    /**
     * Propriétaire à inscrire lorsque l'appelant prend en charge une demande. Au mieux : si l'annuaire est indisponible
     * ou ne connaît pas l'appelant, l'identifiant est conservé sans nom affichable (la prise en charge n'échoue pas).
     *
     * @param callerId identifiant de l'appelant (claim {@code userId} de son jeton)
     * @param tenantId tenant du jeton
     * @return le propriétaire à inscrire, ou vide si l'identifiant de l'appelant est inconnu
     */
    public Optional<Assignee> callerAsAssignee(UUID callerId, String tenantId) {
        if (callerId == null) {
            return Optional.empty();
        }
        try {
            UUID tenant = UUID.fromString(tenants.internal(tenantId).canonicalId());
            return Optional.of(directory.find(tenant, callerId)
                .map(u -> new Assignee(u.userId(), u.displayName()))
                .orElse(new Assignee(callerId, null)));
        } catch (RuntimeException e) {
            log.warn("Nom du propriétaire non résolu lors de la prise en charge ({})", e.getClass().getSimpleName());
            return Optional.of(new Assignee(callerId, null));
        }
    }

    /**
     * Attribue ou réattribue une demande, puis prévient l'attribué (sauf s'il s'attribue la demande lui-même).
     *
     * @param requestId demande
     * @param userId    nouvel attribué
     * @param callerId  appelant
     * @param tenantId  tenant du jeton
     * @return demande mise à jour
     * @throws ExchangeException 400 si l'utilisateur n'est pas un utilisateur actif de ce tenant, 503 si auth-service est indisponible
     */
    public ExchangeRequestResponse assign(UUID requestId, UUID userId, UUID callerId, String tenantId) {
        UUID tenant = UUID.fromString(tenants.internal(tenantId).canonicalId());
        UserInfo user;
        try {
            user = directory.find(tenant, userId).orElseThrow(() ->
                new ExchangeException("Utilisateur inconnu ou inactif dans cet établissement", HttpStatus.BAD_REQUEST));
        } catch (IllegalStateException e) {
            log.error("Validation de l'attribué impossible : {}", e.getMessage());
            throw new ExchangeException("Annuaire des utilisateurs indisponible", HttpStatus.SERVICE_UNAVAILABLE);
        }
        ExchangeRequestResponse response = requests.assign(requestId, new Assignee(user.userId(), user.displayName()),
            callerAsAssignee(callerId, tenantId).orElse(null), tenantId);
        if (!user.userId().equals(callerId) && user.email() != null && !user.email().isBlank()) {
            mailer.sendAssigned(user.email(), user.displayName(), requestId);
        }
        return response;
    }
}
