package be.clinitrak.batch.feign;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Client d'ethics-service : rappels de rapports annuels d'un tenant (jeton de service de ce tenant). */
@FeignClient(name = "ethics-service", url = "${clinitrak.services.ethics-service.url}")
public interface EthicsClient {

    /**
     * @param authorization jeton de service du tenant
     * @return rappels en attente d'envoi (J-60, J-30, J-0)
     */
    @GetMapping("/api/v1/ethics/annual-reports/reminders")
    List<Map<String, Object>> pendingReminders(@RequestHeader("Authorization") String authorization);

    /**
     * Marque un rappel comme envoyé.
     *
     * @param authorization jeton de service du tenant
     * @param reportId      rapport annuel
     * @param threshold     seuil (J-60, J-30, J-0)
     */
    @PostMapping("/api/v1/ethics/annual-reports/{reportId}/reminders/{threshold}")
    void markReminderSent(@RequestHeader("Authorization") String authorization,
                          @PathVariable("reportId") UUID reportId, @PathVariable("threshold") String threshold);
}
