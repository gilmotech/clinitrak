package be.clinitrak.ctc.controller;

import be.clinitrak.ctc.dto.FinancialContractCreateRequest;
import be.clinitrak.ctc.dto.FinancialContractResponse;
import be.clinitrak.ctc.service.FinancialContractService;
import be.clinitrak.ctc.tenant.TenantContext;
import be.clinitrak.ctc.dto.FinancialContractUpdateRequest;
import be.clinitrak.ctc.dto.ContractStatusRequest;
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
 * Contrôleur REST pour la gestion des contrats financiers CTC.
 *
 * <p>Fournit les endpoints de consultation et de création des contrats financiers.
 * Toutes les opérations sont scoped au tenant courant extrait du {@link TenantContext}.
 */
@Slf4j
@RestController
@RequestMapping("/api/v1/ctc/financial-contracts")
@RequiredArgsConstructor
@Tag(name = "Contrats Financiers", description = "Gestion des contrats et conventions financières des études")
public class FinancialContractController {

    private final FinancialContractService service;

    /**
     * Retourne tous les contrats financiers du tenant courant.
     *
     * @return 200 OK avec la liste des contrats
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('ROLE_CTC_MANAGER', 'ROLE_CTC_COORDINATOR', 'ROLE_SUPER_ADMIN')")
    @Operation(summary = "Lister les contrats", description = "Retourne tous les contrats financiers du tenant courant")
    public ResponseEntity<List<FinancialContractResponse>> getAll() {
        String tenantId = TenantContext.getTenantId();
        return ResponseEntity.ok(service.getAll(tenantId));
    }

    /**
     * Crée un nouveau contrat financier.
     *
     * @param request données de création du contrat
     * @return 201 Created avec le contrat créé
     */
    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ROLE_CTC_MANAGER', 'ROLE_CTC_COORDINATOR', 'ROLE_CTC_COFI', 'ROLE_CTC_PM', 'ROLE_ADMIN_TENANT', 'ROLE_SUPER_ADMIN', 'ROLE_SERVICE_BATCH')")
    @Operation(summary = "Détail d'un contrat", description = "Lecture ouverte aux rôles financiers (utilisée par le billing-service)")
    public ResponseEntity<FinancialContractResponse> getById(@PathVariable java.util.UUID id) {
        return ResponseEntity.ok(service.getById(id, TenantContext.getTenantId()));
    }

    /**
     * Contrats actifs à échéancier daté (génération automatique des échéances par le batch-service).
     *
     * @return 200 OK avec les identifiants
     */
    @GetMapping("/billable")
    @PreAuthorize("hasAnyRole('ROLE_SERVICE_BATCH', 'ROLE_CTC_COFI', 'ROLE_ADMIN_TENANT', 'ROLE_SUPER_ADMIN')")
    @Operation(summary = "Contrats facturables", description = "Contrats actifs ayant un échéancier daté (usage batch-service)")
    public ResponseEntity<List<java.util.UUID>> billable() {
        return ResponseEntity.ok(service.getBillableContractIds(TenantContext.getTenantId()));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ROLE_CTC_MANAGER', 'ROLE_CTC_COORDINATOR')")
    @Operation(summary = "Créer un contrat", description = "Enregistre un nouveau contrat financier (statut DRAFT)")
    public ResponseEntity<FinancialContractResponse> create(
        @Valid @RequestBody FinancialContractCreateRequest request
    ) {
        String tenantId = TenantContext.getTenantId();
        log.debug("POST /api/v1/ctc/financial-contracts — création pour étude {}", request.studyId());
        FinancialContractResponse response = service.create(request, tenantId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * Modifie les champs éditables (contrat financier).
     *
     * @param id      identifiant
     * @param request nouvelles valeurs
     * @return 200 OK avec l'objet mis à jour
     */
    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ROLE_CTC_MANAGER', 'ROLE_CTC_COORDINATOR')")
    @Operation(summary = "Modifier : contrat financier")
    public ResponseEntity<FinancialContractResponse> update(
        @PathVariable java.util.UUID id, @Valid @RequestBody FinancialContractUpdateRequest request
    ) {
        return ResponseEntity.ok(service.update(id, request, TenantContext.getTenantId()));
    }

    /**
     * Remplace le plan de facturation (client, TVA, échéances datées) d'un contrat en brouillon.
     *
     * @param id      identifiant
     * @param request plan
     * @return 200 OK avec le contrat
     */
    @PutMapping("/{id}/billing-plan")
    @PreAuthorize("hasAnyRole('ROLE_CTC_MANAGER', 'ROLE_CTC_COORDINATOR', 'ROLE_CTC_COFI', 'ROLE_CTC_PM', 'ROLE_ADMIN_TENANT', 'ROLE_SUPER_ADMIN')")
    @Operation(summary = "Plan de facturation", description = "Client, TVA et échéances datées ; somme = montant ; contrat DRAFT seulement")
    public ResponseEntity<FinancialContractResponse> setBillingPlan(
        @PathVariable java.util.UUID id, @Valid @RequestBody be.clinitrak.ctc.dto.BillingPlanRequest request
    ) {
        return ResponseEntity.ok(service.setBillingPlan(id, request, TenantContext.getTenantId()));
    }

    /**
     * Avenant au plan de facturation d'un contrat actif : les échéances déjà facturées sont figées.
     *
     * @param id      identifiant
     * @param request plan complet, motif et éventuel nouveau montant
     * @return 200 OK avec le contrat
     */
    @PutMapping("/{id}/billing-plan/amendment")
    @PreAuthorize("hasAnyRole('ROLE_CTC_MANAGER', 'ROLE_CTC_COORDINATOR', 'ROLE_CTC_COFI', 'ROLE_CTC_PM', 'ROLE_ADMIN_TENANT', 'ROLE_SUPER_ADMIN')")
    @Operation(summary = "Avenant au plan", description = "Contrat ACTIVE ; échéances déjà facturées inchangées ; somme = montant (éventuellement modifié)")
    public ResponseEntity<FinancialContractResponse> amendBillingPlan(
        @PathVariable java.util.UUID id, @Valid @RequestBody be.clinitrak.ctc.dto.PlanAmendmentRequest request
    ) {
        return ResponseEntity.ok(service.amendBillingPlan(id, request, TenantContext.getTenantId()));
    }

    /**
     * Change le statut (contrat financier). Un statut terminal est définitif (409).
     *
     * @param id      identifiant
     * @param request nouveau statut
     * @return 200 OK avec l'objet mis à jour
     */
    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('ROLE_CTC_MANAGER', 'ROLE_CTC_COORDINATOR') "
        + "or (hasRole('ROLE_CTC_COFI') and #request.status().name() == 'ACTIVE')")
    @Operation(summary = "Changer le statut : contrat financier",
        description = "CTC_MANAGER et CTC_COORDINATOR : tout statut autorisé par les transitions ; CTC_COFI : activation (ACTIVE) uniquement")
    public ResponseEntity<FinancialContractResponse> updateStatus(
        @PathVariable java.util.UUID id, @Valid @RequestBody ContractStatusRequest request
    ) {
        return ResponseEntity.ok(service.updateStatus(id, request, TenantContext.getTenantId()));
    }

    /**
     * Supprime logiquement l'objet (contrat financier).
     *
     * @param id identifiant
     * @return 204 No Content
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ROLE_CTC_MANAGER')")
    @Operation(summary = "Supprimer : contrat financier")
    public ResponseEntity<Void> delete(@PathVariable java.util.UUID id) {
        service.delete(id, TenantContext.getTenantId());
        return ResponseEntity.noContent().build();
    }
}
