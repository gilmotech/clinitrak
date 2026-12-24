package be.clinitrak.pharmacy.domain.entity;

import be.clinitrak.pharmacy.domain.enums.CatalogKind;
import be.clinitrak.pharmacy.domain.enums.DrugForm;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

/**
 * Entrée du catalogue de médicaments : référence réutilisable à la création d'un médicament d'étude
 * ou comme composant d'une préparation. {@code tenantId} null = entrée partagée en lecture seule.
 */
@Getter
@Setter
@Entity
@Table(name = "pharmacy_catalog")
public class CatalogItem extends BaseEntity {

    /** Tenant propriétaire ; null pour une entrée partagée entre tous les tenants. */
    @Column(name = "tenant_id")
    private String tenantId;

    /** Nom affiché. */
    @Column(name = "name", nullable = false)
    private String name;

    /** Dénomination commune internationale. */
    @Column(name = "inn")
    private String inn;

    /** Code ATC. */
    @Column(name = "atc_code", length = 20)
    private String atcCode;

    /** Dosage. */
    @Column(name = "dosage", length = 100)
    private String dosage;

    /** Forme galénique. */
    @Enumerated(EnumType.STRING)
    @Column(name = "form", length = 50)
    private DrugForm form;

    /** Fabricant. */
    @Column(name = "manufacturer")
    private String manufacturer;

    /** Conditions de conservation. */
    @Column(name = "storage_conditions", columnDefinition = "TEXT")
    private String storageConditions;

    /** Nature de l'entrée. */
    @Enumerated(EnumType.STRING)
    @Column(name = "kind", nullable = false, length = 30)
    private CatalogKind kind;

    /** Provenance de l'entrée. */
    @Enumerated(EnumType.STRING)
    @Column(name = "source", nullable = false, length = 20)
    private be.clinitrak.pharmacy.domain.enums.CatalogSource source = be.clinitrak.pharmacy.domain.enums.CatalogSource.MANUAL;

    /** Identifiant de l'entrée dans la source externe (clé de mise à jour lors d'une synchronisation). */
    @Column(name = "source_id", length = 100)
    private String sourceId;

    /** Dernière synchronisation depuis la source externe. */
    @Column(name = "source_synced_at")
    private java.time.Instant sourceSyncedAt;

    /** Une entrée désactivée n'est plus proposée mais reste référencée par les médicaments existants. */
    @Column(name = "active", nullable = false)
    private boolean active = true;
}
