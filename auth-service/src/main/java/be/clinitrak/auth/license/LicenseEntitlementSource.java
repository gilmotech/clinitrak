package be.clinitrak.auth.license;

import be.clinitrak.auth.domain.entity.TenantModule;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.service.EntitlementSource;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

/**
 * Droits issus de la licence signée (mode ON_PREMISE) pour le seul tenant qu'elle désigne.
 * Les modules sont exprimés en {@link TenantModule} transitoires (jamais persistés).
 */
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "clinitrak.deployment.mode", havingValue = "ON_PREMISE")
public class LicenseEntitlementSource implements EntitlementSource {

    private final LicenseService licenseService;
    private final TenantRepository tenantRepository;

    @Override
    public List<TenantModule> findByTenantId(UUID tenantId) {
        return licenseService.current()
            .filter(l -> tenantRepository.findById(tenantId)
                .map(t -> t.getSlug().equals(l.tenantSlug())).orElse(false))
            .map(l -> l.modules().stream()
                .map(m -> TenantModule.builder()
                    .tenantId(tenantId).moduleCode(m.code()).active(true)
                    .startDate(l.validFrom()).endDate(licenseService.lastEffectiveDay(l, m))
                    .options(m.options()).build())
                .toList())
            .orElse(List.of());
    }
}
