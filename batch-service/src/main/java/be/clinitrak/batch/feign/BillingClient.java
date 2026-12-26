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
    /**
     * Paramètres de facturation du tenant (destinataires de l'e-mail des brouillons).
     *
     * @param authorization en-tête {@code Bearer <jeton de service>}
     * @return les paramètres, ou null s'ils ne sont pas renseignés (204)
     */
    @org.springframework.web.bind.annotation.GetMapping("/api/v1/billing/settings")
    Map<String, Object> settings(@RequestHeader("Authorization") String authorization);

    /**
     * Exécute les envois d'export planifiés dus pour le tenant du jeton.
     *
     * @param authorization en-tête {@code Bearer <jeton de service>}
     * @return un résultat par envoi tenté ({@code scheduleId}, {@code status} SENT ou FAILED, {@code error})
     */
    @PostMapping("/api/v1/billing/export-schedules/run-due")
    List<Map<String, Object>> runDueExports(@RequestHeader("Authorization") String authorization);

    @PostMapping("/api/v1/billing/invoices/from-contract/{contractId}/due")
    List<Map<String, Object>> generateDue(@RequestHeader("Authorization") String authorization,
                                          @PathVariable("contractId") UUID contractId);
}
