package be.clinitrak.auth.license;

import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.repository.TenantRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * En installation locale, crée au démarrage le tenant désigné par la licence s'il n'existe pas encore.
 */
@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "clinitrak.deployment.mode", havingValue = "ON_PREMISE")
public class LicenseTenantProvisioner implements ApplicationRunner {

    private final LicenseService licenseService;
    private final TenantRepository tenantRepository;

    @Override
    public void run(ApplicationArguments args) {
        licenseService.current().ifPresent(this::provision);
    }

    /**
     * Crée le tenant de la licence s'il manque.
     *
     * @param license licence installée
     */
    @Transactional
    public void provision(License license) {
        if (!tenantRepository.existsBySlug(license.tenantSlug())) {
            tenantRepository.save(Tenant.builder().slug(license.tenantSlug()).name(license.customer()).build());
            log.info("Tenant '{}' créé à partir de la licence {}", license.tenantSlug(), license.licenseId());
        }
    }
}
