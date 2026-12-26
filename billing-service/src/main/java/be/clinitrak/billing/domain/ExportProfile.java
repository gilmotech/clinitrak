package be.clinitrak.billing.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Profil d'export comptable sauvegardé : quelles colonnes, dans quel ordre, sous quels en-têtes, dans quel format. Les colonnes
 * sont stockées en JSON ({@code [{"code":"number","header":"Numéro"}]}) pour garder l'ordre et les en-têtes personnalisés.
 */
@Entity
@Table(name = "export_profiles")
@Getter
@Setter
@NoArgsConstructor
public class ExportProfile extends BaseEntity {

    @Column(name = "tenant_id", nullable = false, length = 64, updatable = false)
    private String tenantId;

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Column(name = "description", length = 500)
    private String description;

    /** {@code csv} ou {@code json}. */
    @Column(name = "format", nullable = false, length = 10)
    private String format;

    /** {@code LINE} (une ligne par ligne de facture) ou {@code DOCUMENT} (une ligne par document). */
    @Column(name = "granularity", nullable = false, length = 10)
    private String granularity;

    @Column(name = "delimiter", nullable = false, length = 2)
    private String delimiter;

    @Column(name = "decimal_separator", nullable = false, length = 1)
    private String decimalSeparator;

    /** Montants des notes de crédit exportés en négatif (sinon positifs, le type de document portant le sens). */
    @Column(name = "credit_note_negative", nullable = false)
    private boolean creditNoteNegative;

    @Column(name = "columns_json", nullable = false, columnDefinition = "TEXT")
    private String columnsJson;
}
