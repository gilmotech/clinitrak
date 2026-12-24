package be.clinitrak.billing.controller;

import be.clinitrak.billing.domain.InvoiceStatus;
import be.clinitrak.billing.dto.InvoiceActionRequest;
import be.clinitrak.billing.dto.InvoiceRequest;
import be.clinitrak.billing.dto.InvoiceResponse;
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

import java.util.Map;
import java.util.UUID;

/**
 * API des factures ({@code /api/v1/billing/invoices}). Réservée au module BILLING (contrôlé au gateway) et aux rôles
 * financiers : CTC_COFI, CTC_PM, ADMIN_TENANT, SUPER_ADMIN.
 */
@RestController
@RequestMapping("/api/v1/billing/invoices")
@PreAuthorize("hasAnyAuthority('ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
@RequiredArgsConstructor
public class InvoiceController {

    private final InvoiceService service;

    /** Recherche paginée. */
    @GetMapping
    public Page<InvoiceResponse> search(@RequestParam(required = false) InvoiceStatus status,
                                        @RequestParam(required = false) String studyId, Pageable pageable) {
        return service.search(status, studyId, pageable);
    }

    /** Nombre de factures en retard. */
    @GetMapping("/overdue-count")
    public Map<String, Long> overdue() {
        return Map.of("overdue", service.overdueCount());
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
    public ResponseEntity<InvoiceResponse> fromContract(
        @Valid @RequestBody be.clinitrak.billing.dto.InvoiceFromContractRequest request, Authentication auth) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createFromContract(request, auth.getName()));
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
    public InvoiceResponse issue(@PathVariable UUID id, @Valid @RequestBody(required = false) InvoiceActionRequest action) {
        return service.issue(id, action);
    }

    /** Paiement. */
    @PostMapping("/{id}/pay")
    public InvoiceResponse pay(@PathVariable UUID id, @Valid @RequestBody(required = false) InvoiceActionRequest action) {
        return service.markPaid(id, action);
    }

    /** Annulation (motif obligatoire). */
    @PostMapping("/{id}/cancel")
    public InvoiceResponse cancel(@PathVariable UUID id, @Valid @RequestBody InvoiceActionRequest action) {
        return service.cancel(id, action);
    }
}
