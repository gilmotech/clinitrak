package be.clinitrak.exchange.service;

import be.clinitrak.exchange.directory.InternalUserDirectory;
import be.clinitrak.exchange.directory.InternalUserDirectory.Recipient;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Prévient les utilisateurs actifs des rôles destinataires d'une destination qu'une demande vient d'arriver dans leur file.
 * Un utilisateur qui cumule plusieurs rôles destinataires ne reçoit qu'un courriel. Asynchrone, au mieux : jamais d'échec
 * propagé à la soumission, aucune adresse journalisée.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ExchangeQueueNotifier {

    private final InternalUserDirectory directory;
    private final ExchangeDestinationService destinations;
    private final ExchangeAssignmentMailer mailer;

    /**
     * @param requestId demande soumise
     * @param tenantId  tenant (UUID canonique) de la demande
     * @param code      code de sa destination
     * @param label     libellé de sa destination (non sensible)
     */
    @Async
    public void notifyNewRequest(UUID requestId, UUID tenantId, String code, String label) {
        try {
            Set<String> roles = destinations.recipientRoles(tenantId.toString(), code);
            Map<UUID, Recipient> unique = new LinkedHashMap<>();
            for (String role : roles) {
                for (Recipient r : directory.recipients(tenantId, role)) {
                    unique.putIfAbsent(r.userId(), r);
                }
            }
            unique.values().stream()
                .filter(r -> r.email() != null && !r.email().isBlank())
                .map(Recipient::email).distinct()
                .forEach(email -> mailer.sendQueueRequestArrived(email, requestId, label));
        } catch (RuntimeException e) {
            log.warn("File de destination non notifiée ({})", e.getClass().getSimpleName());
        }
    }
}
