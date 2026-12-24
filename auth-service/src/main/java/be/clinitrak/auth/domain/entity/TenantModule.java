package be.clinitrak.auth.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

/**
 * Droit d'un tenant sur un module : un module est utilisable si {@code active} est vrai
 * et que la date du jour est comprise entre {@code startDate} et {@code endDate} (inclus).
 */
@Entity
@Table(name = "tenant_modules", uniqueConstraints = {
    @UniqueConstraint(name = "uk_tenant_module", columnNames = {"tenant_id", "module_code"})
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TenantModule extends BaseEntity {

    /** Tenant propriétaire du droit. */
    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    /** Code du module du catalogue. */
    @Column(name = "module_code", nullable = false, length = 30)
    private String moduleCode;

    /** Premier jour de validité. */
    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    /** Dernier jour de validité (inclus) ; {@code null} = sans échéance. */
    @Column(name = "end_date")
    private LocalDate endDate;

    /** Interrupteur manuel d'activation. */
    @Builder.Default
    @Column(name = "active", nullable = false)
    private boolean active = true;

    /** Options JSON propres à l'abonnement (quotas, fonctionnalités), optionnelles. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "options", columnDefinition = "jsonb")
    private Map<String, Object> options;

    /**
     * Indique si le droit est utilisable à la date donnée.
     *
     * @param today date de référence
     * @return true si actif et dans la fenêtre de dates
     */
    public boolean isEffectiveOn(LocalDate today) {
        return active
            && !today.isBefore(startDate)
            && (endDate == null || !today.isAfter(endDate));
    }
}
