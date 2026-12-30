package be.clinitrak.pharmacy.controller;

import be.clinitrak.pharmacy.dto.*;
import be.clinitrak.pharmacy.service.CatalogService;
import be.clinitrak.pharmacy.service.DrugComponentService;
import be.clinitrak.pharmacy.tenant.TenantContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

/**
 * Catalogue de médicaments (ex : NaCl 0,9 %) et composition des préparations.
 * Lecture : pharmacien, responsable CTC, super-admin ; écriture : pharmacien.
 */
@RestController
@RequestMapping("/api/v1/pharmacy")
@RequiredArgsConstructor
@Tag(name = "Catalogue de médicaments et préparations")
public class PharmacyCatalogController {

    private static final String READ = "hasAnyRole('ROLE_PHARMACIST','ROLE_CTC_MANAGER','ROLE_SUPER_ADMIN')";
    private static final String WRITE = "hasRole('ROLE_PHARMACIST')";

    private final CatalogService catalogService;
    private final DrugComponentService componentService;
    private final be.clinitrak.pharmacy.service.CatalogSyncService syncService;

    /**
     * Recherche dans le catalogue.
     *
     * @param q               filtre sur nom, DCI ou code ATC
     * @param includeInactive inclure les entrées désactivées
     * @return entrées visibles du tenant
     */
    @GetMapping("/catalog")
    @PreAuthorize(READ)
    @Operation(summary = "Rechercher dans le catalogue de médicaments")
    public List<CatalogItemResponse> search(@RequestParam(required = false) String q,
                                            @RequestParam(defaultValue = "false") boolean includeInactive) {
        return catalogService.search(TenantContext.getTenantId(), q, includeInactive);
    }

    /**
     * @param request entrée
     * @return 201 avec l'entrée créée
     */
    @PostMapping("/catalog")
    @PreAuthorize(WRITE)
    @Operation(summary = "Ajouter une entrée au catalogue")
    public ResponseEntity<CatalogItemResponse> create(@Valid @RequestBody CatalogItemRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(catalogService.create(request, TenantContext.getTenantId()));
    }

    /**
     * @param id      entrée
     * @param request nouvelles valeurs
     * @return entrée modifiée
     */
    @PutMapping("/catalog/{id}")
    @PreAuthorize(WRITE)
    @Operation(summary = "Modifier une entrée du catalogue (hors partagées et officielles)")
    public CatalogItemResponse update(@PathVariable UUID id, @Valid @RequestBody CatalogItemRequest request) {
        return catalogService.update(id, request, TenantContext.getTenantId());
    }

    /**
     * @param id entrée
     * @return 204
     */
    @DeleteMapping("/catalog/{id}")
    @PreAuthorize(WRITE)
    @Operation(summary = "Désactiver une entrée du catalogue", description = "Les médicaments existants gardent leur référence")
    public ResponseEntity<Void> deactivate(@PathVariable UUID id) {
        catalogService.deactivate(id, TenantContext.getTenantId());
        return ResponseEntity.noContent().build();
    }

    /**
     * @param file fichier CSV ou XLSX
     * @return bilan de l'import
     */
    @PostMapping(value = "/catalog/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize(WRITE)
    @Operation(summary = "Importer le catalogue depuis un fichier CSV/XLSX")
    public CatalogImportResult importFile(@RequestParam("file") MultipartFile file) {
        return catalogService.importFile(file, TenantContext.getTenantId());
    }

    /**
     * Synchronise le catalogue partagé avec la source officielle configurée.
     *
     * @param force passe outre le garde-fou contre une désactivation massive
     * @return bilan
     */
    @PostMapping("/catalog/sync")
    @PreAuthorize("hasAnyRole('ROLE_SUPER_ADMIN','ROLE_SERVICE_BATCH')")
    @Operation(summary = "Synchroniser le catalogue avec la source officielle",
        description = "409 si aucune source n'est configurée ou si l'instantané est suspect")
    public CatalogSyncResult sync(@RequestParam(defaultValue = "false") boolean force) {
        return syncService.syncAll(force);
    }

    /**
     * @param id préparation
     * @return composants
     */
    @GetMapping("/drugs/{id}/components")
    @PreAuthorize(READ)
    @Operation(summary = "Composition d'une préparation")
    public List<DrugComponentResponse> components(@PathVariable UUID id) {
        return componentService.list(id, TenantContext.getTenantId());
    }

    /**
     * @param id      préparation
     * @param request composant
     * @return 201 avec le composant
     */
    @PostMapping("/drugs/{id}/components")
    @PreAuthorize(WRITE)
    @Operation(summary = "Ajouter un composant (entrée du catalogue ou médicament de l'étude)")
    public ResponseEntity<DrugComponentResponse> addComponent(@PathVariable UUID id, @Valid @RequestBody DrugComponentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(componentService.add(id, request, TenantContext.getTenantId()));
    }

    /**
     * @param id          préparation
     * @param componentId composant
     * @return 204
     */
    @DeleteMapping("/drugs/{id}/components/{componentId}")
    @PreAuthorize(WRITE)
    @Operation(summary = "Retirer un composant")
    public ResponseEntity<Void> removeComponent(@PathVariable UUID id, @PathVariable UUID componentId) {
        componentService.remove(id, componentId, TenantContext.getTenantId());
        return ResponseEntity.noContent().build();
    }
}
