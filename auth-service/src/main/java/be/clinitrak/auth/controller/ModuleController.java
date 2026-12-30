package be.clinitrak.auth.controller;

import be.clinitrak.auth.dto.ModuleResponse;
import be.clinitrak.auth.dto.TenantModuleRequest;
import be.clinitrak.auth.dto.TenantModuleResponse;
import be.clinitrak.auth.service.ModuleEntitlementService;
import be.clinitrak.auth.tenant.TenantContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * API du catalogue de modules vendables et de leurs droits par tenant.
 */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@Tag(name = "Modules", description = "Catalogue de modules vendables et droits par tenant")
public class ModuleController {

    private static final String SUPER_ADMIN = "ROLE_SUPER_ADMIN";

    private final ModuleEntitlementService service;

    /**
     * @return catalogue des modules vendables
     */
    @Operation(summary = "Catalogue des modules")
    @GetMapping("/modules")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<ModuleResponse>> catalog() {
        return ResponseEntity.ok(service.getCatalog());
    }

    /**
     * @return modules actuellement utilisables par le tenant courant
     */
    @Operation(summary = "Modules actifs du tenant courant")
    @GetMapping("/modules/me")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<TenantModuleResponse>> mine() {
        String tenantId = TenantContext.getTenantId();
        if (tenantId == null) {
            throw new AccessDeniedException("Tenant non résolu");
        }
        return ResponseEntity.ok(service.getEffectiveModules(UUID.fromString(tenantId)));
    }

    /**
     * Droits d'un tenant (SUPER_ADMIN, ou utilisateur du tenant concerné).
     *
     * @param id          identifiant du tenant
     * @param auth        authentification courante
     * @return une ligne par module du catalogue
     */
    @Operation(summary = "Droits d'un tenant sur les modules")
    @GetMapping("/tenants/{id}/modules")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<TenantModuleResponse>> tenantModules(
        @PathVariable UUID id, Authentication auth
    ) {
        boolean superAdmin = auth.getAuthorities().stream().anyMatch(a -> SUPER_ADMIN.equals(a.getAuthority()));
        if (!superAdmin && !id.toString().equals(TenantContext.getTenantId())) {
            throw new AccessDeniedException("Accès réservé au tenant concerné ou au SUPER_ADMIN");
        }
        return ResponseEntity.ok(service.getTenantModules(id));
    }

    /**
     * Active/désactive un module pour un tenant (remplacement complet du droit).
     *
     * @param id      identifiant du tenant
     * @param code    code du module
     * @param request nouvel état du droit
     * @return le droit enregistré
     */
    @Operation(summary = "Activer / désactiver un module pour un tenant (SUPER_ADMIN)")
    @PutMapping("/tenants/{id}/modules/{code}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<TenantModuleResponse> setEntitlement(
        @PathVariable UUID id,
        @PathVariable String code,
        @Valid @RequestBody TenantModuleRequest request
    ) {
        return ResponseEntity.ok(service.setEntitlement(id, code.toUpperCase(), request));
    }
}
