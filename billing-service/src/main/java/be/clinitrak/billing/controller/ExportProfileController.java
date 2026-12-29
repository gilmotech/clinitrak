package be.clinitrak.billing.controller;

import be.clinitrak.billing.dto.ExportColumnInfo;
import be.clinitrak.billing.dto.ExportProfileRequest;
import be.clinitrak.billing.dto.ExportProfileResponse;
import be.clinitrak.billing.service.ExportProfileService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Profils d'export comptable ({@code /api/v1/billing/export-profiles}) : catalogue de colonnes, profils sauvegardés par
 * établissement, et export d'une période selon un profil. Réservé aux rôles financiers (module BILLING contrôlé au gateway).
 */
@RestController
@RequestMapping("/api/v1/billing/export-profiles")
@PreAuthorize("hasAnyAuthority('ROLE_CTC_COFI','ROLE_CTC_PM','ROLE_ADMIN_TENANT','ROLE_SUPER_ADMIN')")
@RequiredArgsConstructor
public class ExportProfileController {

    private final ExportProfileService service;
    private final be.clinitrak.billing.service.ExportDeliveryService deliveries;

    /** Colonnes exportables. */
    @GetMapping("/columns")
    public List<ExportColumnInfo> columns() {
        return service.columns();
    }

    /** Profils de l'établissement. */
    @GetMapping
    public List<ExportProfileResponse> list() {
        return service.list();
    }

    /** Crée un profil (201). */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ExportProfileResponse create(@Valid @RequestBody ExportProfileRequest request) {
        return service.create(request);
    }

    /** Remplace un profil. */
    @PutMapping("/{id}")
    public ExportProfileResponse update(@PathVariable UUID id, @Valid @RequestBody ExportProfileRequest request) {
        return service.update(id, request);
    }

    /** Supprime un profil (204). */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        service.delete(id);
    }

    /**
     * Envoie l'export d'une période vers une destination webhook. Renvoie la trace de l'envoi (statut SENT ou FAILED) ;
     * un échec du serveur distant n'est pas une erreur de cette API.
     */
    @PostMapping("/{id}/send")
    public be.clinitrak.billing.dto.ExportDeliveryResponse send(@PathVariable UUID id,
                                                                @Valid @RequestBody be.clinitrak.billing.dto.ExportSendRequest request) {
        return deliveries.send(id, request.destinationId(), request.from(), request.to());
    }

    /** Historique des derniers envois. */
    @GetMapping("/deliveries")
    public List<be.clinitrak.billing.dto.ExportDeliveryResponse> history() {
        return deliveries.history();
    }

    /** Fichier d'export d'une période (un an maximum) selon le profil. */
    @GetMapping("/{id}/file")
    public ResponseEntity<byte[]> file(@PathVariable UUID id,
                                       @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                       @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        ExportProfileService.ProfileFile f = service.run(id, from, to);
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(f.filename()).build().toString())
            .contentType(MediaType.parseMediaType(f.contentType()))
            .body(f.content());
    }
}
