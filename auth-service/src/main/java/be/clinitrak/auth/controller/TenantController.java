package be.clinitrak.auth.controller;

import be.clinitrak.auth.dto.TenantCreateRequest;
import be.clinitrak.auth.dto.TenantResponse;
import be.clinitrak.auth.service.TenantManagementService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Gestion des tenants (SUPER_ADMIN). auth-service est propriétaire des tenants et de leurs modules.
 */
@RestController
@RequestMapping("/api/v1/tenants")
@RequiredArgsConstructor
@Tag(name = "Tenants", description = "Création et liste des établissements")
public class TenantController {

    private final TenantManagementService service;

    /**
     * @param request données du tenant et modules initiaux
     * @return 201 avec le tenant créé
     */
    @Operation(summary = "Créer un tenant avec ses modules initiaux (SUPER_ADMIN)")
    @PostMapping
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<TenantResponse> create(@Valid @RequestBody TenantCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request));
    }

    /**
     * @return tous les tenants avec leurs modules effectifs
     */
    @Operation(summary = "Lister les tenants et leurs modules (SUPER_ADMIN)")
    @GetMapping
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<List<TenantResponse>> list() {
        return ResponseEntity.ok(service.list());
    }
}
