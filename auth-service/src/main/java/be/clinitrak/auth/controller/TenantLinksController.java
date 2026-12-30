package be.clinitrak.auth.controller;

import be.clinitrak.auth.dto.TenantLinksDto;
import be.clinitrak.auth.service.TenantLinksService;
import be.clinitrak.auth.tenant.TenantContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/** Liens externes de l'établissement courant ({@code /api/v1/tenant/links}) : socle, sans règle de module. */
@RestController
@RequestMapping("/api/v1/tenant/links")
@RequiredArgsConstructor
@Tag(name = "Liens", description = "Liens externes de l'établissement (DataCollect)")
public class TenantLinksController {

    private final TenantLinksService service;

    /** @return les liens du tenant courant (lus par tout utilisateur connecté) */
    @Operation(summary = "Liens externes du tenant courant")
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<TenantLinksDto> get() {
        return ResponseEntity.ok(service.get(tenant()));
    }

    /**
     * Remplace les liens (ADMIN_TENANT ou SUPER_ADMIN). Un lien nul ou vide supprime le lien.
     *
     * @param body nouveaux liens ; 400 si l'adresse n'est pas https (ou http vers localhost)
     * @return liens enregistrés
     */
    @Operation(summary = "Remplace les liens externes du tenant courant")
    @PutMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN_TENANT')")
    public ResponseEntity<TenantLinksDto> replace(@Valid @RequestBody TenantLinksDto body) {
        return ResponseEntity.ok(service.replace(tenant(), body));
    }

    private static UUID tenant() {
        String tenantId = TenantContext.getTenantId();
        if (tenantId == null) {
            throw new AccessDeniedException("Tenant non résolu");
        }
        return UUID.fromString(tenantId);
    }
}
