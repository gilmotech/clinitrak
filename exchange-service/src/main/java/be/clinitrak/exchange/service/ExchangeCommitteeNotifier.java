package be.clinitrak.exchange.service;

import be.clinitrak.exchange.directory.InternalUserDirectory;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Prévient le secrétariat du comité d'éthique (utilisateurs actifs {@code ROLE_CE_SECRETARY} du tenant) qu'une demande vient
 * d'arriver dans sa file. Asynchrone, au mieux : jamais d'échec propagé à la soumission, aucune adresse journalisée.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ExchangeCommitteeNotifier {

    /** Rôle notifié. */
    static final String SECRETARY_ROLE = "ROLE_CE_SECRETARY";

    private final InternalUserDirectory directory;
    private final ExchangeAssignmentMailer mailer;

    /**
     * @param requestId demande soumise
     * @param tenantId  tenant (UUID canonique) de la demande
     */
    @Async
    public void notifyNewRequest(UUID requestId, UUID tenantId) {
        try {
            directory.recipients(tenantId, SECRETARY_ROLE).stream()
                .filter(r -> r.email() != null && !r.email().isBlank())
                .forEach(r -> mailer.sendCommitteeRequestArrived(r.email(), requestId));
        } catch (RuntimeException e) {
            log.warn("Secrétariat du comité non notifié ({})", e.getClass().getSimpleName());
        }
    }
}
