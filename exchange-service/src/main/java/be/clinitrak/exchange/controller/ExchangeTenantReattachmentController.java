package be.clinitrak.exchange.controller;

import be.clinitrak.exchange.service.ExchangeTenantReattachmentService;
import be.clinitrak.exchange.tenant.TenantContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Administration : rattachement des anciennes demandes d'échange (stockées sous le slug) à l'UUID de leur tenant.
 */
@RestController
@RequestMapping("/api/v1/exchange/admin")
@RequiredArgsConstructor
@Tag(name = "Exchange Admin", description = "Rattachement des données d'échange au tenant canonique")
public class ExchangeTenantReattachmentController {

    private final ExchangeTenantReattachmentService service;

    /**
     * Rattache les données du tenant du jeton interne de l'appelant ; sans effet sur les autres tenants. Idempotent.
     *
     * @return nombre de demandes, messages et documents rattachés
     */
    @PostMapping("/tenant-reattachment")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN_TENANT')")
    @Operation(summary = "Rattacher les anciennes demandes d'échange au tenant (UUID)",
        description = "Réécrit tenant_id = UUID pour les lignes stockées sous le slug du tenant de l'appelant. Idempotent.")
    public ResponseEntity<ExchangeTenantReattachmentService.Result> reattach() {
        return ResponseEntity.ok(service.reattach(TenantContext.getTenantId()));
    }
}
