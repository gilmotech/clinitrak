package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.TenantModule;

import java.util.List;
import java.util.UUID;

/**
 * Origine des droits d'un tenant sur les modules : base de données (SaaS) ou licence signée (installation locale).
 * Les droits sont exprimés en {@link TenantModule} (dates, interrupteur, options) pour partager les règles
 * d'effectivité.
 */
public interface EntitlementSource {

    /**
     * @param tenantId identifiant du tenant
     * @return tous ses droits (actifs ou non, éventuellement hors dates)
     */
    List<TenantModule> findByTenantId(UUID tenantId);
}
