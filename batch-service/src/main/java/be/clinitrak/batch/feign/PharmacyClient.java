package be.clinitrak.batch.feign;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;

import java.util.Map;

/**
 * Client Feign vers le pharmacy-service CliniTrak.
 * Appelé avec un jeton de service limité à un tenant (voir {@code ServiceAuthClient}).
 */
@FeignClient(name = "pharmacy-service", url = "${clinitrak.services.pharmacy-service.url}")
public interface PharmacyClient {

    /**
     * Récupère les alertes actives (stock faible, péremption) du tenant porté par le jeton.
     *
     * @param authorization en-tête {@code Bearer <jeton de service>}
     * @return objet {@code {alerts: [...], criticalCount: n}}
     */
    @GetMapping("/api/v1/pharmacy/alerts")
    Map<String, Object> getAlerts(@RequestHeader("Authorization") String authorization);
}
