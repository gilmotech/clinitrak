package be.clinitrak.billing.service;

import be.clinitrak.billing.domain.*;
import be.clinitrak.billing.dto.InvoiceActionRequest;
import be.clinitrak.billing.dto.InvoiceLineRequest;
import be.clinitrak.billing.dto.InvoiceRequest;
import be.clinitrak.billing.dto.InvoiceResponse;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.billing.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Cycle de vie des factures. Règles (à valider par le métier et la comptabilité) :
 * <ul>
 *   <li>un brouillon est librement modifiable et supprimable (suppression logique), sans numéro ;</li>
 *   <li>l'émission attribue le numéro {@code AAAA-NNNNN} (continu par tenant et par année) et fige la facture ;</li>
 *   <li>une facture émise ne se modifie plus : paiement ou annulation seulement ; payée ou annulée = final ;</li>
 *   <li>les montants sont toujours recalculés ici (TVA arrondie par ligne, demi-supérieur).</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class InvoiceService {

    private final InvoiceRepository invoices;
    private final InvoiceSequenceRepository sequences;
    private final Clock clock;

    /** Création d'un brouillon. */
    @Transactional
    public InvoiceResponse create(InvoiceRequest request, String createdBy) {
        Invoice invoice = new Invoice();
        invoice.setTenantId(tenant());
        invoice.setCreatedBy(createdBy);
        apply(invoice, request);
        return view(invoices.save(invoice));
    }

    /** Remplacement du contenu d'un brouillon. */
    @Transactional
    public InvoiceResponse update(UUID id, InvoiceRequest request) {
        Invoice invoice = find(id);
        requireStatus(invoice, InvoiceStatus.DRAFT, "Seul un brouillon est modifiable");
        apply(invoice, request);
        return view(invoice);
    }

    /** Suppression d'un brouillon. */
    @Transactional
    public void deleteDraft(UUID id) {
        Invoice invoice = find(id);
        requireStatus(invoice, InvoiceStatus.DRAFT, "Seul un brouillon peut être supprimé : annulez une facture émise");
        invoice.softDelete();
    }

    /** Lecture d'une facture. */
    @Transactional(readOnly = true)
    public InvoiceResponse get(UUID id) {
        return view(find(id));
    }

    /** Recherche paginée. */
    @Transactional(readOnly = true)
    public Page<InvoiceResponse> search(InvoiceStatus status, String studyId, Pageable pageable) {
        return invoices.search(tenant(), status, studyId, pageable).map(this::view);
    }

    /** Émission : numéro attribué, facture figée. */
    @Transactional
    public InvoiceResponse issue(UUID id, InvoiceActionRequest action) {
        Invoice invoice = find(id);
        requireStatus(invoice, InvoiceStatus.DRAFT, "Seul un brouillon peut être émis");
        LocalDate issueDate = action != null && action.date() != null ? action.date() : today();
        if (issueDate.isAfter(today())) {
            throw new BillingException("La date d'émission ne peut pas être dans le futur", HttpStatus.BAD_REQUEST);
        }
        if (invoice.getDueDate() != null && invoice.getDueDate().isBefore(issueDate)) {
            throw new BillingException("L'échéance est antérieure à la date d'émission", HttpStatus.BAD_REQUEST);
        }
        if (invoice.getTotalInclVat().signum() <= 0) {
            throw new BillingException("Une facture à zéro ne peut pas être émise", HttpStatus.CONFLICT);
        }
        invoice.setInvoiceNumber(nextNumber(invoice.getTenantId(), issueDate.getYear()));
        invoice.setIssueDate(issueDate);
        invoice.setStatus(InvoiceStatus.ISSUED);
        return view(invoice);
    }

    /** Enregistrement du paiement d'une facture émise. */
    @Transactional
    public InvoiceResponse markPaid(UUID id, InvoiceActionRequest action) {
        Invoice invoice = find(id);
        requireStatus(invoice, InvoiceStatus.ISSUED, "Seule une facture émise peut être marquée payée");
        LocalDate paid = action != null && action.date() != null ? action.date() : today();
        if (paid.isAfter(today()) || paid.isBefore(invoice.getIssueDate())) {
            throw new BillingException("Date de paiement invalide (avant l'émission ou dans le futur)", HttpStatus.BAD_REQUEST);
        }
        invoice.setPaidAt(paid);
        invoice.setStatus(InvoiceStatus.PAID);
        return view(invoice);
    }

    /** Annulation d'un brouillon ou d'une facture émise non payée ; motif obligatoire. */
    @Transactional
    public InvoiceResponse cancel(UUID id, InvoiceActionRequest action) {
        Invoice invoice = find(id);
        if (invoice.getStatus() == InvoiceStatus.PAID || invoice.getStatus() == InvoiceStatus.CANCELLED) {
            throw new BillingException("Une facture payée ou déjà annulée ne peut plus être annulée", HttpStatus.CONFLICT);
        }
        if (action == null || action.reason() == null || action.reason().isBlank()) {
            throw new BillingException("Le motif d'annulation est obligatoire", HttpStatus.BAD_REQUEST);
        }
        invoice.setCancelReason(action.reason().trim());
        invoice.setStatus(InvoiceStatus.CANCELLED);
        return view(invoice);
    }

    /** Nombre de factures émises en retard. */
    @Transactional(readOnly = true)
    public long overdueCount() {
        return invoices.countOverdue(tenant(), today());
    }

    // ── interne ──────────────────────────────────────────────────────────────

    private void apply(Invoice invoice, InvoiceRequest r) {
        invoice.setCustomerName(r.customerName().trim());
        invoice.setCustomerVat(r.customerVat());
        invoice.setCustomerAddress(r.customerAddress());
        invoice.setStudyId(r.studyId());
        invoice.setContractId(r.contractId());
        invoice.setCurrency(r.currency() == null ? "EUR" : r.currency());
        invoice.setDueDate(r.dueDate());
        invoice.setNotes(r.notes());
        invoice.getLines().clear();
        BigDecimal excl = BigDecimal.ZERO;
        BigDecimal vat = BigDecimal.ZERO;
        int position = 1;
        for (InvoiceLineRequest lr : r.lines()) {
            InvoiceLine line = new InvoiceLine();
            line.setInvoice(invoice);
            line.setPosition(position++);
            line.setDescription(lr.description().trim());
            line.setQuantity(lr.quantity());
            line.setUnitPrice(lr.unitPrice());
            line.setVatRate(lr.vatRate());
            line.setLineExcl(lineExcl(lr));
            line.setLineVat(lineVat(line.getLineExcl(), lr.vatRate()));
            excl = excl.add(line.getLineExcl());
            vat = vat.add(line.getLineVat());
            invoice.getLines().add(line);
        }
        invoice.setTotalExclVat(excl);
        invoice.setTotalVat(vat);
        invoice.setTotalInclVat(excl.add(vat));
    }

    /** Montant HT d'une ligne : quantité × prix unitaire, arrondi au centime. */
    static BigDecimal lineExcl(InvoiceLineRequest l) {
        return l.quantity().multiply(l.unitPrice()).setScale(2, RoundingMode.HALF_UP);
    }

    /** TVA d'une ligne, arrondie au centime. */
    static BigDecimal lineVat(BigDecimal excl, BigDecimal rate) {
        return excl.multiply(rate).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
    }

    private String nextNumber(String tenantId, int year) {
        InvoiceSequence seq = sequences.lockFor(tenantId, year).orElseGet(() -> {
            InvoiceSequence s = new InvoiceSequence();
            s.setTenantId(tenantId);
            s.setYear(year);
            return s;
        });
        seq.setLastValue(seq.getLastValue() + 1);
        sequences.saveAndFlush(seq);
        return "%d-%05d".formatted(year, seq.getLastValue());
    }

    private Invoice find(UUID id) {
        return invoices.findActive(id, tenant()).orElseThrow(() -> new BillingException("Facture introuvable", HttpStatus.NOT_FOUND));
    }

    private static void requireStatus(Invoice invoice, InvoiceStatus expected, String message) {
        if (invoice.getStatus() != expected) {
            throw new BillingException(message, HttpStatus.CONFLICT);
        }
    }

    private InvoiceResponse view(Invoice invoice) {
        return InvoiceResponse.of(invoice, today());
    }

    private LocalDate today() {
        return LocalDate.now(clock);
    }

    private static String tenant() {
        String tenant = TenantContext.get();
        if (tenant == null || tenant.isBlank()) {
            throw new BillingException("Tenant non résolu", HttpStatus.FORBIDDEN);
        }
        return tenant;
    }
}
