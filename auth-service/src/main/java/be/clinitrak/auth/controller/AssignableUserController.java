package be.clinitrak.auth.controller;

import be.clinitrak.auth.dto.AssignableUserResponse;
import be.clinitrak.auth.service.AssignableUserService;
import be.clinitrak.auth.tenant.TenantContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Sélecteur d'utilisateurs internes à qui attribuer un dossier ({@code /api/v1/users/assignable}). */
@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
@Tag(name = "Utilisateurs", description = "Utilisateurs attribuables du tenant courant")
public class AssignableUserController {

    private final AssignableUserService service;

    /**
     * Utilisateurs actifs du tenant courant (celui du jeton), triés par nom, 200 au plus. Champs minimaux : identifiant,
     * nom affichable et rôle.
     *
     * @param role filtre facultatif, avec ou sans préfixe (ex. {@code CTC_COORDINATOR}, {@code ROLE_CE_SECRETARY})
     * @return utilisateurs attribuables
     */
    @Operation(summary = "Utilisateurs internes actifs du tenant courant (sélecteur « Attribuer à… »)")
    @GetMapping("/assignable")
    @PreAuthorize("hasAnyRole('CTC_MANAGER','CTC_COORDINATOR','SUPER_ADMIN')")
    public ResponseEntity<List<AssignableUserResponse>> assignable(@RequestParam(required = false) String role) {
        String tenantId = TenantContext.getTenantId();
        if (tenantId == null) {
            throw new AccessDeniedException("Tenant non résolu");
        }
        return ResponseEntity.ok(service.list(UUID.fromString(tenantId), role));
    }
}
