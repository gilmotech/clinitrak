package be.clinitrak.ctc.client;

import be.clinitrak.ctc.exception.CtcException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Client du billing-service : ne sert qu'à savoir quelles échéances d'un contrat sont déjà facturées (avenant au plan).
 * Le JWT de l'appelant est transmis tel quel, donc billing-service ne répond que pour le tenant de l'appelant.
 * <p>
 * Si {@code clinitrak.services.billing-service.url} est vide, le billing-service n'est pas déployé : aucune facture n'existe,
 * aucune échéance n'est figée. Si l'URL est renseignée mais que le service ne répond pas, l'avenant est refusé (503) plutôt
 * que d'écraser des échéances peut-être déjà facturées.
 */
@Component
public class BillingClient {

    private final RestClient restClient;
    private final boolean enabled;

    /** @param baseUrl URL de billing-service, vide si non déployé */
    public BillingClient(RestClient.Builder builder, @Value("${clinitrak.services.billing-service.url:}") String baseUrl) {
        this.enabled = baseUrl != null && !baseUrl.isBlank();
        this.restClient = enabled ? builder.baseUrl(baseUrl).build() : null;
    }

    /**
     * @param contractId contrat
     * @return rangs des échéances déjà facturées (brouillons et documents non annulés)
     * @throws CtcException 503 si billing-service est configuré mais injoignable ou refuse
     */
    public Set<Integer> invoicedInstallments(UUID contractId) {
        if (!enabled) {
            return Set.of();
        }
        try {
            List<Integer> ranks = restClient.get().uri("/api/v1/billing/invoices/contracts/{id}/installments", contractId)
                .headers(this::forwardAuthorization).retrieve().body(new ParameterizedTypeReference<List<Integer>>() { });
            return ranks == null ? Set.of() : Set.copyOf(ranks);
        } catch (RestClientResponseException e) {
            throw new CtcException("billing-service a répondu " + e.getStatusCode().value()
                + " : impossible de vérifier les échéances déjà facturées", HttpStatus.SERVICE_UNAVAILABLE);
        } catch (Exception e) {
            throw new CtcException("billing-service injoignable : impossible de vérifier les échéances déjà facturées",
                HttpStatus.SERVICE_UNAVAILABLE);
        }
    }

    private void forwardAuthorization(HttpHeaders headers) {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            String auth = attrs.getRequest().getHeader(HttpHeaders.AUTHORIZATION);
            if (auth != null) {
                headers.set(HttpHeaders.AUTHORIZATION, auth);
            }
        }
    }
}
