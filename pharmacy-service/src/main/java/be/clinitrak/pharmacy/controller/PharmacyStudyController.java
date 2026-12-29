package be.clinitrak.pharmacy.controller;

import be.clinitrak.pharmacy.dto.StudyReferenceRequest;
import be.clinitrak.pharmacy.dto.StudyReferenceResponse;
import be.clinitrak.pharmacy.service.StudyReferenceService;
import be.clinitrak.pharmacy.tenant.TenantContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Référentiel d'études du module Pharmacie (utile surtout quand le module CTC n'est pas souscrit).
 */
@RestController
@RequestMapping("/api/v1/pharmacy/studies")
@RequiredArgsConstructor
@Tag(name = "Études (référentiel Pharmacie)", description = "Études connues du module Pharmacie")
public class PharmacyStudyController {

    private static final String ROLES = "hasAnyRole('ROLE_PHARMACIST','ROLE_CTC_MANAGER','ROLE_SUPER_ADMIN')";

    private final StudyReferenceService service;

    /**
     * @param request informations de l'étude
     * @return 201 avec l'étude et son identifiant
     */
    @PostMapping
    @PreAuthorize(ROLES)
    @Operation(summary = "Créer une étude (module CTC non souscrit)")
    public ResponseEntity<StudyReferenceResponse> create(@Valid @RequestBody StudyReferenceRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request, TenantContext.getTenantId()));
    }

    /** @return études du tenant */
    @GetMapping
    @PreAuthorize(ROLES)
    @Operation(summary = "Lister les études du référentiel")
    public ResponseEntity<List<StudyReferenceResponse>> list() {
        return ResponseEntity.ok(service.list(TenantContext.getTenantId()));
    }

    /**
     * @param studyId identifiant de l'étude
     * @return l'étude
     */
    @GetMapping("/{studyId}")
    @PreAuthorize(ROLES)
    @Operation(summary = "Détail d'une étude")
    public ResponseEntity<StudyReferenceResponse> get(@PathVariable String studyId) {
        return ResponseEntity.ok(service.get(studyId, TenantContext.getTenantId()));
    }

    /**
     * @param studyId identifiant de l'étude
     * @param request nouvelles valeurs
     * @return l'étude mise à jour
     */
    @PutMapping("/{studyId}")
    @PreAuthorize(ROLES)
    @Operation(summary = "Modifier une étude")
    public ResponseEntity<StudyReferenceResponse> update(
        @PathVariable String studyId, @Valid @RequestBody StudyReferenceRequest request
    ) {
        return ResponseEntity.ok(service.update(studyId, request, TenantContext.getTenantId()));
    }
}
