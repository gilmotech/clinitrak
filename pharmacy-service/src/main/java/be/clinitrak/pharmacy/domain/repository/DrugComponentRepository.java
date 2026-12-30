package be.clinitrak.pharmacy.domain.repository;

import be.clinitrak.pharmacy.domain.entity.DrugComponent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Accès aux composants de préparations. */
@Repository
public interface DrugComponentRepository extends JpaRepository<DrugComponent, UUID> {

    /**
     * Composants d'une préparation.
     *
     * @param drugId   préparation
     * @param tenantId tenant
     * @return composants
     */
    List<DrugComponent> findByDrugIdAndTenantIdAndDeletedFalse(UUID drugId, String tenantId);

    /**
     * Un composant d'une préparation.
     *
     * @param id       composant
     * @param drugId   préparation
     * @param tenantId tenant
     * @return composant si présent
     */
    Optional<DrugComponent> findByIdAndDrugIdAndTenantIdAndDeletedFalse(UUID id, UUID drugId, String tenantId);
}
