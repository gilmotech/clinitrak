package be.clinitrak.ctc.controller;

import be.clinitrak.ctc.dto.MonitoringVisitCreateRequest;
import be.clinitrak.ctc.dto.MonitoringVisitResponse;
import be.clinitrak.ctc.service.MonitoringVisitService;
import be.clinitrak.ctc.tenant.TenantContext;
import be.clinitrak.ctc.dto.MonitoringVisitUpdateRequest;
import be.clinitrak.ctc.dto.VisitStatusRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Contrôleur REST pour la gestion des visites de monitoring CTC.
 *
 * <p>Fournit les endpoints de consultation et de création des visites de monitoring.
 * Toutes les opérations sont scoped au tenant courant extrait du {@link TenantContext}.
 */
@Slf4j
@RestController
@RequestMapping("/api/v1/ctc/monitoring-visits")
@RequiredArgsConstructor
@Tag(name = "Visites de Monitoring", description = "Gestion des visites de monitoring des études cliniques")
public class MonitoringVisitController {

    private final MonitoringVisitService service;

    /**
     * Retourne toutes les visites de monitoring du tenant courant.
     *
     * @return 200 OK avec la liste des visites
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('ROLE_CTC_MANAGER', 'ROLE_CTC_COORDINATOR', 'ROLE_STUDY_COORDINATOR', 'ROLE_SUPER_ADMIN')")
    @Operation(summary = "Lister les visites", description = "Retourne toutes les visites de monitoring du tenant courant")
    public ResponseEntity<List<MonitoringVisitResponse>> getAll() {
        String tenantId = TenantContext.getTenantId();
        return ResponseEntity.ok(service.getAll(tenantId));
    }

    /**
     * Crée une nouvelle visite de monitoring planifiée.
     *
     * @param request données de création de la visite
     * @return 201 Created avec la visite créée
     */
    @PostMapping
    @PreAuthorize("hasAnyRole('ROLE_CTC_MANAGER', 'ROLE_CTC_COORDINATOR', 'ROLE_STUDY_COORDINATOR')")
    @Operation(summary = "Créer une visite", description = "Planifie une nouvelle visite de monitoring")
    public ResponseEntity<MonitoringVisitResponse> create(
        @Valid @RequestBody MonitoringVisitCreateRequest request
    ) {
        String tenantId = TenantContext.getTenantId();
        log.debug("POST /api/v1/ctc/monitoring-visits — création pour étude {}", request.studyId());
        MonitoringVisitResponse response = service.create(request, tenantId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * Modifie les champs éditables (visite de monitoring).
     *
     * @param id      identifiant
     * @param request nouvelles valeurs
     * @return 200 OK avec l'objet mis à jour
     */
    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ROLE_CTC_MANAGER', 'ROLE_CTC_COORDINATOR', 'ROLE_STUDY_COORDINATOR')")
    @Operation(summary = "Modifier : visite de monitoring")
    public ResponseEntity<MonitoringVisitResponse> update(
        @PathVariable java.util.UUID id, @Valid @RequestBody MonitoringVisitUpdateRequest request
    ) {
        return ResponseEntity.ok(service.update(id, request, TenantContext.getTenantId()));
    }

    /**
     * Change le statut (visite de monitoring). Un statut terminal est définitif (409).
     *
     * @param id      identifiant
     * @param request nouveau statut
     * @return 200 OK avec l'objet mis à jour
     */
    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('ROLE_CTC_MANAGER', 'ROLE_CTC_COORDINATOR', 'ROLE_STUDY_COORDINATOR')")
    @Operation(summary = "Changer le statut : visite de monitoring")
    public ResponseEntity<MonitoringVisitResponse> updateStatus(
        @PathVariable java.util.UUID id, @Valid @RequestBody VisitStatusRequest request
    ) {
        return ResponseEntity.ok(service.updateStatus(id, request, TenantContext.getTenantId()));
    }

    /**
     * Supprime logiquement l'objet (visite de monitoring).
     *
     * @param id identifiant
     * @return 204 No Content
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ROLE_CTC_MANAGER')")
    @Operation(summary = "Supprimer : visite de monitoring")
    public ResponseEntity<Void> delete(@PathVariable java.util.UUID id) {
        service.delete(id, TenantContext.getTenantId());
        return ResponseEntity.noContent().build();
    }
}
