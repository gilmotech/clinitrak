package be.clinitrak.billing.controller;

import be.clinitrak.billing.dto.ExportScheduleRequest;
import be.clinitrak.billing.dto.ExportScheduleResponse;
import be.clinitrak.billing.dto.ScheduleRunResult;
import be.clinitrak.billing.service.ExportScheduleService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * Envois d'export planifiés ({@code /api/v1/billing/export-schedules}). Lecture : rôles financiers ; création, modification,
 * suppression : administrateurs (c'est une sortie de données récurrente) ; {@code run-due} : réservé au job batch.
 */
@RestController
@RequestMapping("/api/v1/billing/export-schedules")
@RequiredArgsConstructor
public class ExportScheduleController {

    private static final String ADMIN = "hasAnyAuthority('ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')";

    private final ExportScheduleService service;

    /** Envois planifiés. */
    @GetMapping
    @PreAuthorize("hasAnyAuthority('ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
    public List<ExportScheduleResponse> list() {
        return service.list();
    }

    /** Crée un envoi planifié (201). */
    @PostMapping
    @PreAuthorize(ADMIN)
    @ResponseStatus(HttpStatus.CREATED)
    public ExportScheduleResponse create(@Valid @RequestBody ExportScheduleRequest request) {
        return service.create(request);
    }

    /** Modifie un envoi planifié. */
    @PutMapping("/{id}")
    @PreAuthorize(ADMIN)
    public ExportScheduleResponse update(@PathVariable UUID id, @Valid @RequestBody ExportScheduleRequest request) {
        return service.update(id, request);
    }

    /** Supprime un envoi planifié (204). */
    @DeleteMapping("/{id}")
    @PreAuthorize(ADMIN)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        service.delete(id);
    }

    /** Exécute les envois dus du tenant du jeton de service (appelé chaque jour par le batch-service). */
    @PostMapping("/run-due")
    @PreAuthorize("hasAuthority('ROLE_SERVICE_BATCH')")
    public List<ScheduleRunResult> runDue() {
        return service.runDue();
    }
}
