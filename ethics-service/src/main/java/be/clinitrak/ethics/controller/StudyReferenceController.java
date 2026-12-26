package be.clinitrak.ethics.controller;

import be.clinitrak.ethics.dto.ManualStudyInfo;
import be.clinitrak.ethics.dto.StudyReferenceResponse;
import be.clinitrak.ethics.service.StudyReferenceService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * Référentiel d'études du module Éthique (utile surtout quand le module CTC n'est pas souscrit).
 */
@RestController
@RequestMapping("/api/v1/ethics/studies")
@RequiredArgsConstructor
@Tag(name = "Études (référentiel Éthique)", description = "Études connues du module Éthique")
public class StudyReferenceController {

    private static final String WRITE_ROLES =
        "hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')";

    private final StudyReferenceService service;

    /**
     * @param request informations de l'étude
     * @return 201 avec l'étude et son identifiant
     */
    @PostMapping
    @PreAuthorize(WRITE_ROLES)
    @Operation(summary = "Créer une étude (module CTC non souscrit)")
    public ResponseEntity<StudyReferenceResponse> create(@Valid @RequestBody ManualStudyInfo request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request));
    }

    /** @return études du tenant */
    @GetMapping
    @PreAuthorize(WRITE_ROLES)
    @Operation(summary = "Lister les études du référentiel")
    public ResponseEntity<List<StudyReferenceResponse>> list() {
        return ResponseEntity.ok(service.list());
    }

    /**
     * @param studyId identifiant de l'étude
     * @return l'étude
     */
    @GetMapping("/{studyId}")
    @PreAuthorize(WRITE_ROLES)
    @Operation(summary = "Détail d'une étude")
    public ResponseEntity<StudyReferenceResponse> get(@PathVariable UUID studyId) {
        return ResponseEntity.ok(service.get(studyId));
    }

    /**
     * @param studyId identifiant de l'étude
     * @param request nouvelles valeurs
     * @return l'étude mise à jour
     */
    @PutMapping("/{studyId}")
    @PreAuthorize(WRITE_ROLES)
    @Operation(summary = "Modifier une étude manuelle")
    public ResponseEntity<StudyReferenceResponse> update(
        @PathVariable UUID studyId, @Valid @RequestBody ManualStudyInfo request
    ) {
        return ResponseEntity.ok(service.update(studyId, request));
    }
}
