package be.clinitrak.pharmacy.domain.repository;

import be.clinitrak.pharmacy.domain.entity.StudyReference;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Repository du référentiel d'études local. */
@Repository
public interface StudyReferenceRepository extends JpaRepository<StudyReference, UUID> {

    /**
     * @param tenantId tenant
     * @param studyId  identifiant d'étude
     * @return la référence si elle existe
     */
    Optional<StudyReference> findByTenantIdAndStudyIdAndDeletedFalse(String tenantId, String studyId);

    /**
     * @param tenantId tenant
     * @return études du tenant triées par titre
     */
    List<StudyReference> findByTenantIdAndDeletedFalseOrderByTitleAsc(String tenantId);
}
