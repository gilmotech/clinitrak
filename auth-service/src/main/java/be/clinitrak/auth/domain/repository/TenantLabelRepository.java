package be.clinitrak.auth.domain.repository;

import be.clinitrak.auth.domain.entity.TenantLabel;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/** Repository des libellés personnalisés par tenant. */
@Repository
public interface TenantLabelRepository extends JpaRepository<TenantLabel, UUID> {

    /** @param tenantId tenant @return ses libellés personnalisés */
    List<TenantLabel> findByTenantId(UUID tenantId);

    /** @param tenantId tenant dont tous les libellés sont supprimés (suppression physique : ce sont des réglages, pas des données métier) */
    void deleteByTenantId(UUID tenantId);
}
