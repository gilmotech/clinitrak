package be.clinitrak.auth.domain.repository;

import be.clinitrak.auth.domain.entity.TenantModule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Repository JPA des droits tenant ↔ module. */
@Repository
public interface TenantModuleRepository extends JpaRepository<TenantModule, UUID> {

    /**
     * @param tenantId identifiant du tenant
     * @return tous les droits (actifs ou non) du tenant
     */
    List<TenantModule> findByTenantId(UUID tenantId);

    /**
     * @param tenantId   identifiant du tenant
     * @param moduleCode code du module
     * @return le droit s'il existe
     */
    Optional<TenantModule> findByTenantIdAndModuleCode(UUID tenantId, String moduleCode);
}
