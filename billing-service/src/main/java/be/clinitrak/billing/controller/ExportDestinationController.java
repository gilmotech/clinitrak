package be.clinitrak.billing.controller;

import be.clinitrak.billing.dto.ExportDestinationRequest;
import be.clinitrak.billing.dto.ExportDestinationResponse;
import be.clinitrak.billing.service.ExportDestinationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * Destinations webhook des exports ({@code /api/v1/billing/export-destinations}). Lecture : rôles financiers ; création,
 * modification et suppression : administrateurs seulement (elles portent un secret et ouvrent une sortie de données).
 */
@RestController
@RequestMapping("/api/v1/billing/export-destinations")
@RequiredArgsConstructor
public class ExportDestinationController {

    private static final String ADMIN = "hasAnyAuthority('ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')";

    private final ExportDestinationService service;

    /** Destinations (jamais le jeton). */
    @GetMapping
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public List<ExportDestinationResponse> list() {
        return service.list();
    }

    /** Crée une destination (201). */
    @PostMapping
    @PreAuthorize(ADMIN)
    @ResponseStatus(HttpStatus.CREATED)
    public ExportDestinationResponse create(@Valid @RequestBody ExportDestinationRequest request) {
        return service.create(request);
    }

    /** Modifie une destination (jeton absent = inchangé). */
    @PutMapping("/{id}")
    @PreAuthorize(ADMIN)
    public ExportDestinationResponse update(@PathVariable UUID id, @Valid @RequestBody ExportDestinationRequest request) {
        return service.update(id, request);
    }

    /** Supprime une destination (204). */
    @DeleteMapping("/{id}")
    @PreAuthorize(ADMIN)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        service.delete(id);
    }
}
