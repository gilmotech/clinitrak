package be.clinitrak.exchange.controller;

import be.clinitrak.exchange.dto.ExchangeDestinationAdminResponse;
import be.clinitrak.exchange.dto.ExchangeDestinationCreateRequest;
import be.clinitrak.exchange.dto.ExchangeDestinationPublicResponse;
import be.clinitrak.exchange.dto.ExchangeDestinationUpdateRequest;
import be.clinitrak.exchange.service.ExchangeDestinationService;
import be.clinitrak.exchange.tenant.ExchangeTenants;
import be.clinitrak.exchange.tenant.TenantContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * Destinations d'échange : liste publique pour le portail (utilisateur authentifié, externe ou interne) et administration par
 * l'administrateur du tenant. Aucune suppression : une destination se désactive, ses demandes restent traitables.
 */
@RestController
@RequestMapping("/api/v1/exchange")
@RequiredArgsConstructor
@Tag(name = "Exchange Destinations", description = "Entités joignables via le module Échange")
public class ExchangeDestinationController {

    private final ExchangeDestinationService service;
    private final ExchangeTenants tenants;

    /**
     * Destinations actives du tenant, dans l'ordre d'affichage, sans rôles internes.
     *
     * @param request requête (tenant du jeton interne ou en-tête {@code X-Tenant-ID} d'un externe)
     * @return destinations proposées au portail
     */
    @GetMapping("/destinations")
    @Operation(summary = "Destinations actives du tenant (portail)")
    public ResponseEntity<List<ExchangeDestinationPublicResponse>> listActive(HttpServletRequest request) {
        return ResponseEntity.ok(service.listActive(tenants.external(tenantKey(request)).canonicalId()));
    }

    /**
     * Toutes les destinations du tenant, avec leurs rôles destinataires.
     *
     * @return destinations (actives ou non)
     */
    @GetMapping("/admin/destinations")
    @PreAuthorize("hasAnyRole('ADMIN_TENANT','SUPER_ADMIN')")
    @Operation(summary = "Destinations du tenant (administration)")
    public ResponseEntity<List<ExchangeDestinationAdminResponse>> listAll() {
        return ResponseEntity.ok(service.listAll(tenants.internal(TenantContext.getTenantId()).canonicalId()));
    }

    /**
     * Crée une destination.
     *
     * @param body données
     * @return la destination créée (201) ; 409 si le code existe, 400 si un rôle est refusé
     */
    @PostMapping("/admin/destinations")
    @PreAuthorize("hasAnyRole('ADMIN_TENANT','SUPER_ADMIN')")
    @Operation(summary = "Créer une destination")
    public ResponseEntity<ExchangeDestinationAdminResponse> create(@Valid @RequestBody ExchangeDestinationCreateRequest body) {
        return ResponseEntity.status(201)
            .body(service.create(body, tenants.internal(TenantContext.getTenantId()).canonicalId()));
    }

    /**
     * Modifie une destination (libellé, description, ordre, rôles destinataires, activation).
     *
     * @param id   destination
     * @param body nouvelles valeurs
     * @return la destination modifiée ; 409 si on désactive CTC
     */
    @PutMapping("/admin/destinations/{id}")
    @PreAuthorize("hasAnyRole('ADMIN_TENANT','SUPER_ADMIN')")
    @Operation(summary = "Modifier une destination")
    public ResponseEntity<ExchangeDestinationAdminResponse> update(@PathVariable UUID id,
                                                                   @Valid @RequestBody ExchangeDestinationUpdateRequest body) {
        return ResponseEntity.ok(service.update(id, body, tenants.internal(TenantContext.getTenantId()).canonicalId()));
    }

    private static String tenantKey(HttpServletRequest request) {
        String tenantId = TenantContext.getTenantId();
        return StringUtils.hasText(tenantId) ? tenantId : request.getHeader("X-Tenant-ID");
    }
}
