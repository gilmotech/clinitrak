package be.clinitrak.batch.feign;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Client Feign vers billing-service, appelé avec un jeton de service limité à un tenant. */
@FeignClient(name = "billing-service", url = "${clinitrak.services.billing-service.url}")
public interface BillingClient {

    /**
     * Génère les brouillons des échéances dues d'un contrat (rien pour celles déjà facturées).
     *
     * @param authorization en-tête {@code Bearer <jeton de service>}
     * @param contractId    contrat
     * @return les factures brouillon créées (liste éventuellement vide)
     */
    @PostMapping("/api/v1/billing/invoices/from-contract/{contractId}/due")
    List<Map<String, Object>> generateDue(@RequestHeader("Authorization") String authorization,
                                          @PathVariable("contractId") UUID contractId);
}
