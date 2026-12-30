package be.clinitrak.billing.controller;

import be.clinitrak.billing.dto.BillingSettingsRequest;
import be.clinitrak.billing.dto.BillingSettingsResponse;
import be.clinitrak.billing.service.BillingSettingsService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/**
 * Paramètres du vendeur ({@code /api/v1/billing/settings}). Lecture : rôles financiers ; écriture : administrateurs.
 */
@RestController
@RequestMapping("/api/v1/billing/settings")
@RequiredArgsConstructor
public class BillingSettingsController {

    private final BillingSettingsService service;

    /** Paramètres courants ; 204 si non renseignés. */
    @GetMapping
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN','ROLE_SERVICE_BATCH')")
    public ResponseEntity<BillingSettingsResponse> get() {
        return service.get().map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    /** Crée ou remplace les paramètres. */
    @PutMapping
    @PreAuthorize("hasAnyAuthority('ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public BillingSettingsResponse put(@Valid @RequestBody BillingSettingsRequest request) {
        return service.save(request);
    }
}
