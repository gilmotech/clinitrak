package be.clinitrak.auth.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.UUID;

/** Libellé d'écran redéfini par un tenant : clé stable du frontend → texte choisi. */
@Entity
@Table(name = "tenant_labels")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TenantLabel extends BaseEntity {

    /** Tenant propriétaire. */
    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    /** Clé stable du libellé (ex. {@code billing.customer.name}). */
    @Column(name = "label_key", nullable = false, length = 100)
    private String labelKey;

    /** Texte affiché à la place du défaut. */
    @Column(name = "label_text", nullable = false, length = 80)
    private String labelText;
}
