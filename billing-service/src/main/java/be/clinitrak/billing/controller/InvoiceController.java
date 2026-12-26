package be.clinitrak.billing.controller;

import be.clinitrak.billing.domain.DocumentType;
import be.clinitrak.billing.domain.InvoiceStatus;
import be.clinitrak.billing.dto.CreditNoteRequest;
import be.clinitrak.billing.dto.InvoiceActionRequest;
import be.clinitrak.billing.dto.InvoiceRequest;
import be.clinitrak.billing.dto.InvoiceResponse;
import be.clinitrak.billing.service.InvoiceExportService;
import be.clinitrak.billing.service.InvoiceService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * API des factures ({@code /api/v1/billing/invoices}). Réservée au module BILLING (contrôlé au gateway). Rôles financiers
 * (CTC_COFI, CTC_PM, CTC_MANAGER, CTC_COORDINATOR, ADMIN_TENANT, SUPER_ADMIN) : tout. Pharmacie et comité d'éthique (PHARMACIST, CE_SECRETARY,
 * CE_COORDINATOR) : uniquement leurs propres brouillons (créer, lire, modifier, supprimer) ; les autres opérations sont
 * financières (méthodes annotées {@code FINANCIAL}).
 */
@RestController
@RequestMapping("/api/v1/billing/invoices")
@PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN','ROLE_PHARMACIST','ROLE_CE_SECRETARY','ROLE_CE_COORDINATOR')")
@RequiredArgsConstructor
public class InvoiceController {

    private final InvoiceService service;
    private final InvoiceExportService exports;

    /** Recherche paginée. */
    @GetMapping
    public Page<InvoiceResponse> search(@RequestParam(required = false) InvoiceStatus status,
                                        @RequestParam(required = false) String studyId,
                                        @RequestParam(required = false) DocumentType type, Pageable pageable) {
        return service.search(status, studyId, type, pageable);
    }

    /** Nombre de factures en retard. */
    @GetMapping("/overdue-count")
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public Map<String, Long> overdue() {
        return Map.of("overdue", service.overdueCount());
    }

    /** Rangs des échéances d'un contrat déjà facturées (appelé par ctc-service pour un avenant au plan). */
    @GetMapping("/contracts/{contractId}/installments")
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public List<Integer> invoicedInstallments(@PathVariable UUID contractId) {
        return service.invoicedInstallments(contractId);
    }

    /** Formats d'export comptable disponibles. */
    @GetMapping("/exports")
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public List<String> exportFormats() {
        return exports.formats();
    }

    /** Export comptable des documents numérotés dont la date d'émission est dans [from, to] (un an maximum). */
    @GetMapping("/exports/{format}")
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public ResponseEntity<byte[]> export(@PathVariable String format,
                                         @RequestParam @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate from,
                                         @RequestParam @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate to) {
        InvoiceExportService.ExportFile file = exports.export(format, from, to);
        return ResponseEntity.ok()
            .header(org.springframework.http.HttpHeaders.CONTENT_DISPOSITION,
                org.springframework.http.ContentDisposition.attachment().filename(file.filename()).build().toString())
            .contentType(org.springframework.http.MediaType.parseMediaType(file.contentType()))
            .body(file.content());
    }

    /** Détail. */
    @GetMapping("/{id}")
    public InvoiceResponse get(@PathVariable UUID id) {
        return service.get(id);
    }

    /** Création d'un brouillon. */
    @PostMapping
    public ResponseEntity<InvoiceResponse> create(@Valid @RequestBody InvoiceRequest request, Authentication auth) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request, auth.getName()));
    }

    /** Génère le brouillon de la prochaine échéance d'un contrat CTC. */
    @PostMapping("/from-contract")
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public ResponseEntity<InvoiceResponse> fromContract(
        @Valid @RequestBody be.clinitrak.billing.dto.InvoiceFromContractRequest request, Authentication auth) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createFromContract(request, auth.getName()));
    }

    /** Génère les brouillons des échéances dues du plan de facturation d'un contrat. */
    @PostMapping("/from-contract/{contractId}/due")
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN','ROLE_SERVICE_BATCH')")
    public ResponseEntity<List<InvoiceResponse>> dueFromContract(
        @PathVariable UUID contractId, @Valid @RequestBody(required = false) be.clinitrak.billing.dto.DueInstallmentsRequest request,
        Authentication auth) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
            service.createDueFromPlan(contractId, request == null ? null : request.upTo(), auth.getName()));
    }

    /** Modification d'un brouillon. */
    @PutMapping("/{id}")
    public InvoiceResponse update(@PathVariable UUID id, @Valid @RequestBody InvoiceRequest request) {
        return service.update(id, request);
    }

    /** Suppression d'un brouillon. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        service.deleteDraft(id);
    }

    /** Émission. */
    @PostMapping("/{id}/issue")
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public InvoiceResponse issue(@PathVariable UUID id, @Valid @RequestBody(required = false) InvoiceActionRequest action) {
        return service.issue(id, action);
    }

    /** Paiement. */
    @PostMapping("/{id}/pay")
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public InvoiceResponse pay(@PathVariable UUID id, @Valid @RequestBody(required = false) InvoiceActionRequest action) {
        return service.markPaid(id, action);
    }

    /** Crée le brouillon d'une note de crédit sur une facture émise ou payée. */
    @PostMapping("/{id}/credit-notes")
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public ResponseEntity<InvoiceResponse> creditNote(@PathVariable UUID id, @Valid @RequestBody CreditNoteRequest request,
                                                      Authentication auth) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createCreditNote(id, request, auth.getName()));
    }

    /** Notes de crédit d'une facture. */
    @GetMapping("/{id}/credit-notes")
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public List<InvoiceResponse> creditNotes(@PathVariable UUID id) {
        return service.creditNotes(id);
    }

    /** PDF d'une facture ou note de crédit émise. */
    @GetMapping(value = "/{id}/pdf", produces = org.springframework.http.MediaType.APPLICATION_PDF_VALUE)
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public ResponseEntity<byte[]> pdf(@PathVariable UUID id) {
        InvoiceService.PdfDocument pdf = service.pdf(id);
        return ResponseEntity.ok()
            .header(org.springframework.http.HttpHeaders.CONTENT_DISPOSITION,
                org.springframework.http.ContentDisposition.attachment().filename(pdf.filename()).build().toString())
            .contentType(org.springframework.http.MediaType.APPLICATION_PDF)
            .body(pdf.content());
    }

    /** Annulation (motif obligatoire). */
    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_MANAGER','ROLE_CTC_COORDINATOR','ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public InvoiceResponse cancel(@PathVariable UUID id, @Valid @RequestBody InvoiceActionRequest action) {
        return service.cancel(id, action);
    }
}
