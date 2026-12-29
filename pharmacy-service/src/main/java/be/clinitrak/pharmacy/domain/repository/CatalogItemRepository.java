package be.clinitrak.pharmacy.domain.repository;

import be.clinitrak.pharmacy.domain.entity.CatalogItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Accès au catalogue : entrées du tenant et entrées partagées (tenant_id null). */
@Repository
public interface CatalogItemRepository extends JpaRepository<CatalogItem, UUID> {

    /**
     * Entrées visibles du tenant (les siennes et les partagées), hors supprimées.
     *
     * @param tenantId tenant courant
     * @return entrées triées par nom
     */
    @Query("select c from CatalogItem c where (c.tenantId = :tenantId or c.tenantId is null) and c.deleted = false order by c.name")
    List<CatalogItem> findVisible(@Param("tenantId") String tenantId);

    /**
     * Entrées partagées issues d'une source donnée (y compris désactivées).
     *
     * @param source provenance
     * @return entrées partagées
     */
    List<CatalogItem> findByTenantIdIsNullAndSource(be.clinitrak.pharmacy.domain.enums.CatalogSource source);

    /**
     * Une entrée visible du tenant par identifiant.
     *
     * @param id       identifiant
     * @param tenantId tenant courant
     * @return entrée si visible
     */
    @Query("select c from CatalogItem c where c.id = :id and (c.tenantId = :tenantId or c.tenantId is null) and c.deleted = false")
    Optional<CatalogItem> findVisibleById(@Param("id") UUID id, @Param("tenantId") String tenantId);
}
