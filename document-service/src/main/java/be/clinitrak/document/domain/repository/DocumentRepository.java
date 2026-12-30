package be.clinitrak.document.domain.repository;

import be.clinitrak.document.domain.entity.Document;
import be.clinitrak.document.domain.enums.DocumentType;
import be.clinitrak.document.domain.enums.ModuleSource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Accès aux documents. <b>Toutes les requêtes sont limitées à un tenant</b> : aucune méthode ne permet de lire
 * un document sans fournir celui du demandeur.
 */
@Repository
public interface DocumentRepository extends JpaRepository<Document, UUID> {

    /**
     * Recherche paginée dans un tenant (documents non supprimés).
     *
     * @param tenantId tenant
     * @param studyId  étude (optionnel)
     * @param type     type (optionnel)
     * @param pageable pagination
     * @return page de documents
     */
    @Query("""
            SELECT d FROM Document d
            WHERE d.tenantId = :tenantId AND d.deletedAt IS NULL
            AND (:studyId IS NULL OR d.studyId = :studyId)
            AND (:type IS NULL OR d.documentType = :type)
            ORDER BY d.createdAt DESC
            """)
    Page<Document> findAllByCriteria(@Param("tenantId") String tenantId, @Param("studyId") UUID studyId,
                                     @Param("type") DocumentType type, Pageable pageable);

    /**
     * Document non supprimé d'un tenant.
     *
     * @param id       identifiant
     * @param tenantId tenant
     * @return le document, s'il existe dans ce tenant
     */
    @Query("SELECT d FROM Document d WHERE d.id = :id AND d.tenantId = :tenantId AND d.deletedAt IS NULL")
    Optional<Document> findActiveById(@Param("id") UUID id, @Param("tenantId") String tenantId);

    /**
     * Versions existantes d'un même fichier (même étude, module, type et nom d'origine), de la plus récente à la plus ancienne.
     *
     * @param tenantId     tenant
     * @param studyId      étude (peut être null : documents globaux)
     * @param moduleSource module
     * @param type         type
     * @param originalName nom d'origine
     * @return versions non supprimées
     */
    @Query("""
            SELECT d FROM Document d
            WHERE d.tenantId = :tenantId AND d.deletedAt IS NULL
            AND ((:studyId IS NULL AND d.studyId IS NULL) OR d.studyId = :studyId)
            AND d.moduleSource = :moduleSource AND d.documentType = :type AND d.originalFileName = :originalName
            ORDER BY d.version DESC
            """)
    List<Document> findSameFile(@Param("tenantId") String tenantId, @Param("studyId") UUID studyId,
                                @Param("moduleSource") ModuleSource moduleSource, @Param("type") DocumentType type,
                                @Param("originalName") String originalName);

    /**
     * Documents rattachés à un parent donné (enfants directs), pour reconstituer une chaîne de versions.
     *
     * @param parentId parent
     * @param tenantId tenant
     * @return enfants non supprimés
     */
    @Query("SELECT d FROM Document d WHERE d.parentDocumentId = :parentId AND d.tenantId = :tenantId AND d.deletedAt IS NULL")
    List<Document> findChildren(@Param("parentId") UUID parentId, @Param("tenantId") String tenantId);
}
