package be.clinitrak.billing.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** Facture d'un établissement (tenant) à un client, éventuellement liée à une étude et à un contrat CTC. */
@Entity
@Table(name = "invoices")
@Getter
@Setter
@NoArgsConstructor
public class Invoice extends BaseEntity {

    @Column(name = "tenant_id", nullable = false, length = 64, updatable = false)
    private String tenantId;

    @Column(name = "invoice_number", length = 30)
    private String invoiceNumber;

    /** Facture ou note de crédit. */
    @Enumerated(EnumType.STRING)
    @Column(name = "doc_type", nullable = false, length = 12, updatable = false)
    private DocumentType docType = DocumentType.INVOICE;

    /** Origine du document ; détermine, pour la pharmacie et l'éthique, qui peut le voir et le modifier. */
    @Enumerated(EnumType.STRING)
    @Column(name = "origin", nullable = false, length = 12, updatable = false)
    private InvoiceOrigin origin = InvoiceOrigin.MANUAL;

    /** Pour une note de crédit : la facture corrigée. */
    @Column(name = "credited_invoice_id", updatable = false)
    private java.util.UUID creditedInvoiceId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InvoiceStatus status = InvoiceStatus.DRAFT;

    @Column(name = "customer_name", nullable = false)
    private String customerName;

    @Column(name = "customer_vat", length = 30)
    private String customerVat;

    @Column(name = "customer_address", length = 500)
    private String customerAddress;

    @Column(name = "study_id", length = 64)
    private String studyId;

    @Column(name = "contract_id", length = 64)
    private String contractId;

    /** Rang de l'échéance du plan de facturation du contrat à laquelle correspond cette facture. */
    @Column(name = "contract_installment")
    private Integer contractInstallment;

    @Column(nullable = false, length = 3)
    private String currency = "EUR";

    @Column(name = "issue_date")
    private LocalDate issueDate;

    @Column(name = "due_date")
    private LocalDate dueDate;

    @Column(name = "paid_at")
    private LocalDate paidAt;

    @Column(name = "total_excl_vat", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalExclVat = BigDecimal.ZERO;

    @Column(name = "total_vat", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalVat = BigDecimal.ZERO;

    @Column(name = "total_incl_vat", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalInclVat = BigDecimal.ZERO;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "cancel_reason", length = 500)
    private String cancelReason;

    @Column(name = "created_by")
    private String createdBy;

    /** Numéro de la facture corrigée (notes de crédit), renseigné à la volée pour les exports ; non persisté. */
    @Transient
    private String creditedInvoiceNumber;

    @OneToMany(mappedBy = "invoice", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position")
    private List<InvoiceLine> lines = new ArrayList<>();
}
