package be.clinitrak.batch.feign;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;

import java.util.List;
import java.util.UUID;

/** Client Feign vers ctc-service, appelé avec un jeton de service limité à un tenant. */
@FeignClient(name = "ctc-service", url = "${clinitrak.services.ctc-service.url}")
public interface CtcClient {

    /**
     * @param authorization en-tête {@code Bearer <jeton de service>}
     * @return identifiants des contrats actifs du tenant qui ont un échéancier daté
     */
    @GetMapping("/api/v1/ctc/financial-contracts/billable")
    List<UUID> billableContracts(@RequestHeader("Authorization") String authorization);
}
