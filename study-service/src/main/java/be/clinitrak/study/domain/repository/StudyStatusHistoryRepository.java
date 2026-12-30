package be.clinitrak.study.domain.repository;

import be.clinitrak.study.domain.entity.StudyStatusHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * Repository JPA pour l'historique des statuts d'études cliniques.
 */
@Repository
public interface StudyStatusHistoryRepository extends JpaRepository<StudyStatusHistory, UUID> {

    /**
     * Retourne l'historique de statut d'une étude, trié du plus récent au plus ancien.
     *
     * @param studyId  identifiant de l'étude
     * @param tenantId identifiant du tenant
     * @return liste des entrées d'historique triée par date décroissante
     */
    @org.springframework.data.jpa.repository.Query(
        "SELECT h FROM StudyStatusHistory h WHERE h.study.id = :studyId AND h.tenantId = :tenantId ORDER BY h.statusDate DESC")
    List<StudyStatusHistory> findByStudyIdAndTenantIdOrderByStatusDateDesc(
        @org.springframework.data.repository.query.Param("studyId") UUID studyId,
        @org.springframework.data.repository.query.Param("tenantId") UUID tenantId);
}
