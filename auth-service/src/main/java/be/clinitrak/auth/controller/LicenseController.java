package be.clinitrak.auth.controller;

import be.clinitrak.auth.dto.LicenseImportRequest;
import be.clinitrak.auth.dto.LicenseStatusResponse;
import be.clinitrak.auth.exception.ConflictException;
import be.clinitrak.auth.license.DeploymentProperties;
import be.clinitrak.auth.license.License;
import be.clinitrak.auth.license.LicenseService;
import be.clinitrak.auth.license.LicenseTenantProvisioner;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Licence de l'installation locale : consultation de l'état et import d'une nouvelle licence signée.
 */
@RestController
@RequestMapping("/api/v1/license")
@RequiredArgsConstructor
@Tag(name = "Licence", description = "Licence signée de l'installation locale")
public class LicenseController {

    private final LicenseService licenseService;
    private final DeploymentProperties properties;
    private final ObjectProvider<LicenseTenantProvisioner> provisioner;
    private final Clock clock;

    /**
     * @return l'état de la licence (mode SAAS : état MISSING, sans licence)
     */
    @Operation(summary = "État de la licence (SUPER_ADMIN)")
    @GetMapping
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<LicenseStatusResponse> status() {
        License l = licenseService.current().orElse(null);
        LocalDate today = LocalDate.now(clock);
        return ResponseEntity.ok(new LicenseStatusResponse(
            properties.mode().name(), licenseService.state().name(),
            l != null ? l.licenseId() : null, l != null ? l.customer() : null,
            l != null ? l.tenantSlug() : null, l != null ? l.validUntil() : null,
            l != null ? ChronoUnit.DAYS.between(today, l.validUntil()) : null,
            l != null ? l.validUntil().plusDays((long) properties.graceDays() + properties.readOnlyDays()) : null,
            l != null ? l.modules().stream().map(License.Module::code).sorted().toList() : List.of()));
    }

    /**
     * Installe une nouvelle licence (installation locale uniquement).
     *
     * @param request contenu du fichier de licence
     * @return l'état après import
     */
    @Operation(summary = "Importer une licence signée (SUPER_ADMIN, installation locale)")
    @PostMapping
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<LicenseStatusResponse> importLicense(@Valid @RequestBody LicenseImportRequest request) {
        if (!properties.onPremise()) {
            throw new ConflictException("Mode SaaS : les modules se gèrent par /api/v1/tenants/{id}/modules");
        }
        License installed = licenseService.importLicense(request.license());
        provisioner.ifAvailable(p -> p.provision(installed));
        return status();
    }
}
