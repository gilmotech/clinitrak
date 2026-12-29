package be.clinitrak.auth.controller;

import be.clinitrak.auth.dto.TenantLabelsRequest;
import be.clinitrak.auth.service.TenantLabelService;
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

import java.util.Map;
import java.util.UUID;

/** Libellés d'écran personnalisés du tenant courant ({@code /api/v1/tenants/me/labels}). */
@RestController
@RequestMapping("/api/v1/tenants/me/labels")
@RequiredArgsConstructor
@Tag(name = "Libellés", description = "Renommage des champs des écrans par établissement")
public class TenantLabelController {

    private final TenantLabelService service;

    /** @return libellés personnalisés du tenant (lus par tous les utilisateurs connectés pour afficher les écrans) */
    @Operation(summary = "Libellés personnalisés du tenant courant")
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, String>> get() {
        return ResponseEntity.ok(service.get(tenant()));
    }

    /**
     * Remplace tous les libellés personnalisés (ADMIN_TENANT ou SUPER_ADMIN).
     *
     * @param request nouveaux libellés ; map vide = retour aux libellés par défaut
     * @param auth    authentification courante
     * @return libellés enregistrés
     */
    @Operation(summary = "Remplace les libellés personnalisés du tenant courant")
    @PutMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN_TENANT')")
    public ResponseEntity<Map<String, String>> replace(@Valid @RequestBody TenantLabelsRequest request, Authentication auth) {
        return ResponseEntity.ok(service.replace(tenant(), request.labels(), auth.getName()));
    }

    private static UUID tenant() {
        String tenantId = TenantContext.getTenantId();
        if (tenantId == null) {
            throw new AccessDeniedException("Tenant non résolu");
        }
        return UUID.fromString(tenantId);
    }
}
