package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.TenantModule;
import be.clinitrak.auth.domain.repository.TenantModuleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

/** Droits lus dans {@code tenant_modules} (mode SAAS, défaut). */
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "clinitrak.deployment.mode", havingValue = "SAAS", matchIfMissing = true)
public class DatabaseEntitlementSource implements EntitlementSource {

    private final TenantModuleRepository repository;

    @Override
    public List<TenantModule> findByTenantId(UUID tenantId) {
        return repository.findByTenantId(tenantId);
    }
}
