package be.clinitrak.billing.dto;

import be.clinitrak.billing.domain.DocumentType;
import be.clinitrak.billing.domain.Invoice;
import be.clinitrak.billing.domain.InvoiceOrigin;
import be.clinitrak.billing.domain.InvoiceStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Facture renvoyée à l'API. */
public record InvoiceResponse(
    UUID id, String invoiceNumber, DocumentType docType, InvoiceOrigin origin, UUID creditedInvoiceId, InvoiceStatus status, String customerName, String customerVat,
    String customerAddress, String studyId, String contractId, String currency, LocalDate issueDate,
    LocalDate dueDate, LocalDate paidAt, boolean overdue, BigDecimal totalExclVat, BigDecimal totalVat,
    BigDecimal totalInclVat, String notes, String cancelReason, List<Line> lines) {

    /** Ligne renvoyée. */
    public record Line(int position, String description, BigDecimal quantity, BigDecimal unitPrice,
                       BigDecimal vatRate, BigDecimal lineExcl, BigDecimal lineVat) {
    }

    /**
     * @param i     facture
     * @param today date du jour (pour l'indicateur de retard)
     * @return la représentation API
     */
    public static InvoiceResponse of(Invoice i, LocalDate today) {
        boolean overdue = i.getStatus() == InvoiceStatus.ISSUED && i.getDueDate() != null && i.getDueDate().isBefore(today);
        return new InvoiceResponse(i.getId(), i.getInvoiceNumber(), i.getDocType(), i.getOrigin(), i.getCreditedInvoiceId(), i.getStatus(), i.getCustomerName(), i.getCustomerVat(),
            i.getCustomerAddress(), i.getStudyId(), i.getContractId(), i.getCurrency(), i.getIssueDate(), i.getDueDate(),
            i.getPaidAt(), overdue, i.getTotalExclVat(), i.getTotalVat(), i.getTotalInclVat(), i.getNotes(),
            i.getCancelReason(), i.getLines().stream().map(l -> new Line(l.getPosition(), l.getDescription(),
                l.getQuantity(), l.getUnitPrice(), l.getVatRate(), l.getLineExcl(), l.getLineVat())).toList());
    }
}
