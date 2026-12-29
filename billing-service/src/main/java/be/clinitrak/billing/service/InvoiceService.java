package be.clinitrak.billing.service;

import be.clinitrak.billing.domain.*;
import be.clinitrak.billing.dto.CreditNoteRequest;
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
import java.util.List;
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
    private final be.clinitrak.billing.client.ContractClient contracts;
    private final BillingSettingsRepository settings;
    private final InvoicePdfService pdfService;
    private final be.clinitrak.fields.CustomValuesService customValues;

    /**
     * Génère le brouillon de la prochaine échéance d'un contrat CTC actif. Le montant du contrat est pris pour un
     * <b>total hors TVA</b> à étaler : chaque échéance vaut total ÷ N arrondi au centime, la dernière solde le reste ;
     * le cumul des factures non annulées ne dépasse jamais le total. Les brouillons annulés libèrent leur échéance.
     */
    @Transactional
    public InvoiceResponse createFromContract(be.clinitrak.billing.dto.InvoiceFromContractRequest r, String createdBy) {
        Caller.requireFinancial();
        String tenant = tenant();
        var contract = contracts.get(r.contractId());
        if (!"ACTIVE".equals(contract.status())) {
            throw new BillingException("Seul un contrat actif peut être facturé (statut : " + contract.status() + ")", HttpStatus.CONFLICT);
        }
        if (contract.amount() == null || contract.amount().signum() <= 0) {
            throw new BillingException("Le contrat n'a pas de montant à facturer", HttpStatus.CONFLICT);
        }
        if (contract.hasPlan()) {
            throw new BillingException("Ce contrat a un échéancier daté : générez ses échéances dues", HttpStatus.CONFLICT);
        }
        String contractId = r.contractId().toString();
        long done = invoices.countForContract(tenant, contractId);
        if (done >= r.installments()) {
            throw new BillingException("Les " + r.installments() + " échéances de ce contrat sont déjà générées", HttpStatus.CONFLICT);
        }
        BigDecimal billed = invoices.sumExclForContract(tenant, contractId);
        BigDecimal remaining = contract.amount().subtract(billed);
        BigDecimal amount = done + 1 == r.installments() ? remaining
            : contract.amount().divide(BigDecimal.valueOf(r.installments()), 2, RoundingMode.HALF_UP).min(remaining);
        if (amount.signum() <= 0) {
            throw new BillingException("Le montant du contrat est déjà entièrement facturé", HttpStatus.CONFLICT);
        }
        String label = "Contrat " + contract.studyId() + " — échéance " + (done + 1) + "/" + r.installments();
        InvoiceRequest request = new InvoiceRequest(r.customerName(), r.customerVat(), r.customerAddress(), contract.studyId(),
            contractId, contract.currency(), r.dueDate(), null,
            List.of(new InvoiceLineRequest(label, BigDecimal.ONE, amount, r.vatRate())));
        return createDraft(request, createdBy, InvoiceOrigin.CONTRACT);
    }

    /**
     * Crée le brouillon d'une note de crédit sur une facture émise ou payée. Règles (à valider par la comptabilité) :
     * <ul>
     *   <li>sans lignes, la note crédite l'intégralité de la facture, à condition qu'aucune autre note active n'existe ;</li>
     *   <li>avec des lignes, le cumul des notes non annulées ne peut dépasser la facture (HT et TTC) ;</li>
     *   <li>la note est numérotée {@code NC-AAAA-NNNNN} à l'émission, dans une série distincte ; montants stockés en positif ;</li>
     *   <li>une note ne se paie pas, ne s'annule pas une fois émise et son brouillon ne se modifie pas (le supprimer et recréer).</li>
     * </ul>
     */
    @Transactional
    public InvoiceResponse createCreditNote(UUID invoiceId, CreditNoteRequest r, String createdBy) {
        Caller.requireFinancial();
        Invoice original = find(invoiceId);
        if (original.getDocType() != DocumentType.INVOICE) {
            throw new BillingException("Une note de crédit ne peut pas être créditée", HttpStatus.CONFLICT);
        }
        if (original.getStatus() != InvoiceStatus.ISSUED && original.getStatus() != InvoiceStatus.PAID) {
            throw new BillingException("Seule une facture émise ou payée peut être créditée", HttpStatus.CONFLICT);
        }
        List<Invoice> active = invoices.findCreditNotes(original.getTenantId(), original.getId()).stream()
            .filter(n -> n.getStatus() != InvoiceStatus.CANCELLED).toList();
        boolean full = r.lines() == null || r.lines().isEmpty();
        if (full && !active.isEmpty()) {
            throw new BillingException("Des notes de crédit existent déjà : précisez les lignes à créditer", HttpStatus.CONFLICT);
        }
        List<InvoiceLineRequest> lines = full ? original.getLines().stream()
            .map(l -> new InvoiceLineRequest(l.getDescription(), l.getQuantity(), l.getUnitPrice(), l.getVatRate())).toList()
            : r.lines();
        Invoice note = new Invoice();
        note.setTenantId(original.getTenantId());
        note.setCreatedBy(createdBy);
        note.setDocType(DocumentType.CREDIT_NOTE);
        note.setCreditedInvoiceId(original.getId());
        note.setCustomerName(original.getCustomerName());
        note.setCustomerVat(original.getCustomerVat());
        note.setCustomerAddress(original.getCustomerAddress());
        note.setStudyId(original.getStudyId());
        note.setCurrency(original.getCurrency());
        note.setNotes(r.reason().trim());
        applyLines(note, lines);
        BigDecimal creditedExcl = active.stream().map(Invoice::getTotalExclVat).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal creditedIncl = active.stream().map(Invoice::getTotalInclVat).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (creditedExcl.add(note.getTotalExclVat()).compareTo(original.getTotalExclVat()) > 0
            || creditedIncl.add(note.getTotalInclVat()).compareTo(original.getTotalInclVat()) > 0) {
            throw new BillingException("Le cumul des notes de crédit dépasserait le montant de la facture "
                + original.getInvoiceNumber(), HttpStatus.CONFLICT);
        }
        return view(invoices.save(note));
    }

    /** Notes de crédit (non supprimées) d'une facture. */
    @Transactional(readOnly = true)
    public List<InvoiceResponse> creditNotes(UUID invoiceId) {
        Caller.requireFinancial();
        Invoice original = find(invoiceId);
        return invoices.findCreditNotes(original.getTenantId(), original.getId()).stream().map(this::view).toList();
    }

    /**
     * Génère les brouillons de toutes les échéances <b>dues</b> (date ≤ {@code upTo}, aujourd'hui par défaut) du plan de
     * facturation d'un contrat actif et pas encore facturées. Chaque échéance donne un brouillon (client, TVA et montant
     * viennent du plan) ; une échéance déjà facturée (brouillon ou facture non annulée) est ignorée, l'index unique en base
     * protégeant des appels simultanés. Renvoie une liste vide s'il n'y a rien à générer.
     */
    @Transactional
    public List<InvoiceResponse> createDueFromPlan(UUID contractId, java.time.LocalDate upTo, String createdBy) {
        Caller.requireFinancial();
        String tenant = tenant();
        var contract = contracts.get(contractId);
        if (!"ACTIVE".equals(contract.status())) {
            throw new BillingException("Seul un contrat actif peut être facturé (statut : " + contract.status() + ")", HttpStatus.CONFLICT);
        }
        if (!contract.hasPlan()) {
            throw new BillingException("Ce contrat n'a pas d'échéancier : utilisez la génération par nombre d'échéances", HttpStatus.CONFLICT);
        }
        if (contract.billingCustomerName() == null || contract.billingVatRate() == null) {
            throw new BillingException("Le plan de facturation du contrat n'a ni client ni taux de TVA", HttpStatus.CONFLICT);
        }
        java.time.LocalDate limit = upTo == null ? today() : upTo;
        String cid = contractId.toString();
        java.util.Set<Integer> done = new java.util.HashSet<>(invoices.findInvoicedInstallments(tenant, cid));
        List<InvoiceResponse> created = new java.util.ArrayList<>();
        for (var inst : contract.installments()) {
            if (inst.dueDate().isAfter(limit) || done.contains(inst.position())) {
                continue;
            }
            String label = (inst.label() != null ? inst.label() : "Échéance " + inst.position() + "/" + contract.installments().size())
                + " — contrat " + contract.studyId();
            InvoiceRequest request = new InvoiceRequest(contract.billingCustomerName(), contract.billingCustomerVat(),
                contract.billingCustomerAddress(), contract.studyId(), cid, contract.currency(), null, null,
                List.of(new InvoiceLineRequest(label, BigDecimal.ONE, inst.amount(), contract.billingVatRate())));
            Invoice draft = new Invoice();
            draft.setTenantId(tenant);
            draft.setCreatedBy(createdBy);
            draft.setContractInstallment(inst.position());
            draft.setOrigin(InvoiceOrigin.CONTRACT);
            apply(draft, request);
            created.add(view(invoices.save(draft)));
        }
        return created;
    }

    /** Création d'un brouillon. */
    @Transactional
    public InvoiceResponse create(InvoiceRequest request, String createdBy) {
        InvoiceOrigin restricted = Caller.restrictedOrigin();
        if (restricted != null && request.contractId() != null) {
            throw new BillingException("La facturation d'un contrat est réservée à la comptabilité", HttpStatus.FORBIDDEN);
        }
        return createDraft(request, createdBy, restricted != null ? restricted : InvoiceOrigin.MANUAL);
    }

    private InvoiceResponse createDraft(InvoiceRequest request, String createdBy, InvoiceOrigin origin) {
        Invoice invoice = new Invoice();
        invoice.setTenantId(tenant());
        invoice.setCreatedBy(createdBy);
        invoice.setOrigin(origin);
        apply(invoice, request);
        return view(invoices.save(invoice));
    }

    /** Remplacement du contenu d'un brouillon. */
    @Transactional
    public InvoiceResponse update(UUID id, InvoiceRequest request) {
        Invoice invoice = findVisible(id);
        requireStatus(invoice, InvoiceStatus.DRAFT, "Seul un brouillon est modifiable");
        if (invoice.getDocType() == DocumentType.CREDIT_NOTE) {
            throw new BillingException("Une note de crédit ne se modifie pas : supprimez le brouillon et recréez-le", HttpStatus.CONFLICT);
        }
        apply(invoice, request);
        return view(invoice);
    }

    /** Suppression d'un brouillon. */
    @Transactional
    public void deleteDraft(UUID id) {
        Invoice invoice = findVisible(id);
        requireStatus(invoice, InvoiceStatus.DRAFT, "Seul un brouillon peut être supprimé : annulez une facture émise");
        invoice.softDelete();
    }

    /** Lecture d'une facture. */
    @Transactional(readOnly = true)
    public InvoiceResponse get(UUID id) {
        return view(findVisible(id));
    }

    /** Recherche paginée. */
    @Transactional(readOnly = true)
    public Page<InvoiceResponse> search(InvoiceStatus status, String studyId, DocumentType docType, Pageable pageable) {
        InvoiceOrigin restricted = Caller.restrictedOrigin();
        if (restricted != null) {
            return invoices.searchOwn(tenant(), status, studyId, docType, restricted, Caller.name(), pageable).map(this::view);
        }
        return invoices.search(tenant(), status, studyId, docType, pageable).map(this::view);
    }

    /** Émission : numéro attribué, facture figée. */
    @Transactional
    public InvoiceResponse issue(UUID id, InvoiceActionRequest action) {
        Caller.requireFinancial();
        Invoice invoice = find(id);
        requireStatus(invoice, InvoiceStatus.DRAFT, "Seul un brouillon peut être émis");
        LocalDate issueDate = action != null && action.date() != null ? action.date() : today();
        if (issueDate.isAfter(today())) {
            throw new BillingException("La date d'émission ne peut pas être dans le futur", HttpStatus.BAD_REQUEST);
        }
        if (invoice.getDocType() == DocumentType.INVOICE && invoice.getDueDate() != null
            && invoice.getDueDate().isBefore(issueDate)) {
            throw new BillingException("L'échéance est antérieure à la date d'émission", HttpStatus.BAD_REQUEST);
        }
        if (invoice.getTotalInclVat().signum() <= 0) {
            throw new BillingException("Une facture à zéro ne peut pas être émise", HttpStatus.CONFLICT);
        }
        invoice.setInvoiceNumber(nextNumber(invoice.getTenantId(), issueDate.getYear(), invoice.getDocType()));
        invoice.setIssueDate(issueDate);
        invoice.setStatus(InvoiceStatus.ISSUED);
        return view(invoice);
    }

    /** Enregistrement du paiement d'une facture émise. */
    @Transactional
    public InvoiceResponse markPaid(UUID id, InvoiceActionRequest action) {
        Caller.requireFinancial();
        Invoice invoice = find(id);
        if (invoice.getDocType() == DocumentType.CREDIT_NOTE) {
            throw new BillingException("Une note de crédit ne se paie pas", HttpStatus.CONFLICT);
        }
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
        Caller.requireFinancial();
        Invoice invoice = find(id);
        if (invoice.getDocType() == DocumentType.CREDIT_NOTE && invoice.getStatus() != InvoiceStatus.DRAFT) {
            throw new BillingException("Une note de crédit émise ne s'annule pas : émettez une facture rectificative", HttpStatus.CONFLICT);
        }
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

    /**
     * Rend le PDF d'une facture ou note de crédit émise. Refusé pour un brouillon ou une facture annulée, et tant que
     * les coordonnées du vendeur ne sont pas renseignées (une facture sans identité du vendeur n'est pas valable). Le PDF est
     * régénéré à chaque appel (jamais stocké) : le bloc « Informations complémentaires » reflète les champs configurables actuels.
     *
     * @return nom de fichier et contenu PDF
     */
    @Transactional(readOnly = true)
    public PdfDocument pdf(UUID id) {
        Caller.requireFinancial();
        Invoice doc = find(id);
        if (doc.getStatus() == InvoiceStatus.DRAFT || doc.getStatus() == InvoiceStatus.CANCELLED) {
            throw new BillingException("Seul un document émis peut être imprimé", HttpStatus.CONFLICT);
        }
        BillingSettings s = settings.findForTenant(doc.getTenantId()).orElseThrow(() -> new BillingException(
            "Renseignez d'abord les coordonnées du vendeur (paramètres de facturation)", HttpStatus.CONFLICT));
        Invoice original = doc.getCreditedInvoiceId() == null ? null : find(doc.getCreditedInvoiceId());
        String name = (doc.getDocType() == DocumentType.CREDIT_NOTE ? "note-de-credit-" : "facture-") + doc.getInvoiceNumber() + ".pdf";
        // Champs configurables imprimables (D5) lus à chaque génération, pour le tenant courant et avec les rôles de l'appelant :
        // le PDF n'est pas stocké, il reflète les valeurs actuelles (D4).
        var extra = customValues.printableFields(InvoiceCustomColumns.OBJECT_TYPE, doc.getId());
        return new PdfDocument(name, pdfService.render(doc, original, s, extra));
    }

    /** Document PDF prêt à être servi. */
    public record PdfDocument(String filename, byte[] content) {
    }

    /**
     * Rangs des échéances d'un contrat déjà facturées (brouillons et documents non annulés). Sert à ctc-service pour figer ces
     * échéances lors d'un avenant au plan ; ne révèle ni montant ni client.
     *
     * @param contractId contrat
     * @return rangs triés, sans doublon
     */
    @Transactional(readOnly = true)
    public java.util.List<Integer> invoicedInstallments(UUID contractId) {
        return invoices.findInvoicedInstallments(tenant(), contractId.toString()).stream().distinct().sorted().toList();
    }

    /** Nombre de factures émises en retard. */
    @Transactional(readOnly = true)
    public long overdueCount() {
        Caller.requireFinancial();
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
        applyLines(invoice, r.lines());
    }

    /** Remplace les lignes et recalcule les totaux (TVA arrondie par ligne). */
    private void applyLines(Invoice invoice, List<InvoiceLineRequest> requests) {
        invoice.getLines().clear();
        BigDecimal excl = BigDecimal.ZERO;
        BigDecimal vat = BigDecimal.ZERO;
        int position = 1;
        for (InvoiceLineRequest lr : requests) {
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

    private String nextNumber(String tenantId, int year, DocumentType type) {
        InvoiceSequence seq = sequences.lockFor(tenantId, year, type.name()).orElseGet(() -> {
            InvoiceSequence s = new InvoiceSequence();
            s.setTenantId(tenantId);
            s.setYear(year);
            s.setDocType(type.name());
            return s;
        });
        seq.setLastValue(seq.getLastValue() + 1);
        sequences.saveAndFlush(seq);
        return type.format(year, seq.getLastValue());
    }

    /** Facture que l'appelant a le droit de voir : tout pour la comptabilité, ses propres documents pour la pharmacie/l'éthique. */
    private Invoice findVisible(UUID id) {
        Invoice invoice = find(id);
        InvoiceOrigin restricted = Caller.restrictedOrigin();
        if (restricted != null && (invoice.getOrigin() != restricted || !java.util.Objects.equals(invoice.getCreatedBy(), Caller.name()))) {
            throw new BillingException("Facture introuvable", HttpStatus.NOT_FOUND);   // 404 : on ne révèle pas son existence
        }
        return invoice;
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
