package be.clinitrak.pharmacy.domain.entity;

import be.clinitrak.pharmacy.domain.enums.ComponentRole;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Composant d'une préparation : une entrée du catalogue (ex : NaCl 0,9 %) <em>ou</em> un autre
 * médicament d'étude, avec rôle, quantité et unité.
 */
@Getter
@Setter
@Entity
@Table(name = "pharmacy_drug_components")
public class DrugComponent extends BaseEntity {

    /** Tenant propriétaire. */
    @Column(name = "tenant_id", nullable = false)
    private String tenantId;

    /** Médicament (préparation) auquel appartient ce composant. */
    @Column(name = "drug_id", nullable = false)
    private UUID drugId;

    /** Entrée du catalogue utilisée (exclusif avec sourceDrugId). */
    @Column(name = "catalog_id")
    private UUID catalogId;

    /** Médicament d'étude utilisé comme composant (exclusif avec catalogId). */
    @Column(name = "source_drug_id")
    private UUID sourceDrugId;

    /** Rôle dans la préparation. */
    @Enumerated(EnumType.STRING)
    @Column(name = "component_role", nullable = false, length = 30)
    private ComponentRole role;

    /** Quantité. */
    @Column(name = "quantity", precision = 12, scale = 3)
    private BigDecimal quantity;

    /** Unité de la quantité. */
    @Column(name = "unit", length = 30)
    private String unit;

    /** Remarques. */
    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;
}
