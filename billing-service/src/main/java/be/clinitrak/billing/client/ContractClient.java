package be.clinitrak.billing.client;

import be.clinitrak.billing.exception.BillingException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Lecture d'un contrat financier dans ctc-service. Transmet le JWT de l'appelant : ctc-service en déduit le tenant,
 * le billing-service ne peut donc lire que les contrats de son propre tenant.
 */
@Component
public class ContractClient {

    /** Contrat tel que renvoyé par ctc-service (champs utiles seulement). */
    public record Contract(UUID id, String studyId, BigDecimal amount, String currency, String status,
                           String billingSchedule, String billingCustomerName, String billingCustomerVat,
                           String billingCustomerAddress, BigDecimal billingVatRate, List<Installment> installments) {

        /** @return vrai si le contrat a un échéancier daté */
        public boolean hasPlan() {
            return installments != null && !installments.isEmpty();
        }
    }

    /** Échéance datée d'un contrat (montant hors TVA). */
    public record Installment(int position, String label, LocalDate dueDate, BigDecimal amount) {
    }

    private final RestClient restClient;

    /**
     * @param builder builder RestClient
     * @param baseUrl URL de ctc-service
     */
    public ContractClient(RestClient.Builder builder,
                          @Value("${clinitrak.services.ctc-service.url:http://localhost:8084}") String baseUrl) {
        this.restClient = builder.baseUrl(baseUrl).build();
    }

    /**
     * @param contractId identifiant du contrat
     * @return le contrat
     * @throws BillingException 404 si inconnu, 502 si ctc-service est injoignable ou refuse
     */
    public Contract get(UUID contractId) {
        try {
            Contract contract = restClient.get().uri("/api/v1/ctc/financial-contracts/{id}", contractId)
                .headers(this::forwardAuthorization).retrieve().body(Contract.class);
            if (contract == null) {
                throw new BillingException("Contrat introuvable", HttpStatus.NOT_FOUND);
            }
            return contract;
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 404) {
                throw new BillingException("Contrat introuvable", HttpStatus.NOT_FOUND);
            }
            if (e.getStatusCode().value() == 403) {
                throw new BillingException("Lecture du contrat refusée par ctc-service", HttpStatus.FORBIDDEN);
            }
            throw new BillingException("ctc-service a répondu " + e.getStatusCode().value(), HttpStatus.BAD_GATEWAY);
        } catch (BillingException e) {
            throw e;
        } catch (Exception e) {
            throw new BillingException("ctc-service injoignable", HttpStatus.BAD_GATEWAY);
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
