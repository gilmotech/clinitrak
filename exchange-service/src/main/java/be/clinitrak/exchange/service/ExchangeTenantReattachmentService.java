package be.clinitrak.exchange.service;

import be.clinitrak.exchange.domain.repository.ExchangeDocumentRepository;
import be.clinitrak.exchange.domain.repository.ExchangeMessageRepository;
import be.clinitrak.exchange.domain.repository.ExchangeRequestRepository;
import be.clinitrak.exchange.tenant.ExchangeTenants;
import be.clinitrak.exchange.tenant.TenantScope;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Rattachement des anciennes données au tenant canonique.
 *
 * <p>Avant la correction, une demande créée par un externe était stockée avec {@code tenant_id} = slug de
 * {@code X-Tenant-ID}. Le slug ne peut pas être converti en UUID en SQL pur (la correspondance est dans la base
 * d'auth-service) : cette opération réécrit, pour <b>le seul tenant de l'appelant</b>, les lignes (demandes, messages,
 * documents, supprimées logiquement comprises) portant le slug de ce tenant. Elle est idempotente.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ExchangeTenantReattachmentService {

    /**
     * Nombre de lignes rattachées.
     *
     * @param requests  demandes
     * @param messages  messages
     * @param documents documents
     */
    public record Result(int requests, int messages, int documents) {
    }

    private final ExchangeRequestRepository requests;
    private final ExchangeMessageRepository messages;
    private final ExchangeDocumentRepository documents;
    private final ExchangeTenants tenants;

    /**
     * Réécrit sous l'UUID du tenant les lignes stockées sous son slug.
     *
     * @param tenantKey tenant du jeton interne de l'appelant (jamais une valeur fournie dans le corps de la requête)
     * @return lignes modifiées (0 partout si tout est déjà rattaché)
     * @throws be.clinitrak.exchange.exception.ExchangeException 400/404/503 si le tenant ne peut pas être résolu
     */
    @Transactional
    public Result reattach(String tenantKey) {
        TenantScope scope = tenants.internal(tenantKey);
        if (scope.legacyIds().isEmpty()) {
            // Slug inconnu (annuaire muet) : on ne devine rien
            return new Result(0, 0, 0);
        }
        Result result = new Result(
            requests.reattachTenant(scope.canonicalId(), scope.legacyIds()),
            messages.reattachTenant(scope.canonicalId(), scope.legacyIds()),
            documents.reattachTenant(scope.canonicalId(), scope.legacyIds()));
        log.info("Rattachement au tenant {} : {} demande(s), {} message(s), {} document(s)",
            scope.canonicalId(), result.requests(), result.messages(), result.documents());
        return result;
    }
}
