package be.clinitrak.billing.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.io.Serializable;

/** Compteur de numérotation continue par tenant et par année. */
@Entity
@Table(name = "invoice_sequences")
@IdClass(InvoiceSequence.Key.class)
@Getter
@Setter
@NoArgsConstructor
public class InvoiceSequence {

    @Id
    @Column(name = "tenant_id", length = 64)
    private String tenantId;

    @Id
    @Column(name = "year")
    private int year;

    /** Série : {@code INVOICE} ou {@code CREDIT_NOTE}. */
    @Id
    @Column(name = "doc_type", length = 12)
    private String docType = DocumentType.INVOICE.name();

    @Column(name = "last_value", nullable = false)
    private int lastValue;

    /** Clé composite. */
    public record Key(String tenantId, int year, String docType) implements Serializable {
    }
}
