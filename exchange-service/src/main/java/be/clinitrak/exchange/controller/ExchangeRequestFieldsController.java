package be.clinitrak.exchange.controller;

import be.clinitrak.exchange.security.ExchangeJwtService;
import be.clinitrak.exchange.service.ExchangeRequestFields;
import be.clinitrak.exchange.service.ExchangeRequestFields.ExternalFieldDefinition;
import be.clinitrak.exchange.service.ExchangeRequestService;
import be.clinitrak.exchange.tenant.TenantContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Champs configurables des demandes d'échange côté <b>externe</b> (JWT externe, ADR-002).
 *
 * <p>L'API générique {@code /api/v1/exchange/custom-values} est réservée au personnel interne (voir
 * {@code SecurityConfig}) : elle ne sait pas limiter un appelant à « ses » demandes ni traiter « liste de rôles vide »
 * autrement que « tous ». Ces endpoints dédiés imposent donc, pour un externe : propriétaire de la demande, tenant de la
 * requête, champ ouvert <b>explicitement</b> à son rôle externe, jamais de champ sensible.
 */
@RestController
@RequestMapping("/api/v1/exchange/requests")
@RequiredArgsConstructor
@Tag(name = "Exchange Custom Fields", description = "Champs configurables des demandes (portail externe)")
@PreAuthorize("hasAnyRole('EXTERNAL_COMPANY','EXTERNAL_INVESTIGATOR','EXTERNAL_CE_REQUESTOR')")
public class ExchangeRequestFieldsController {

    /**
     * Corps de modification.
     *
     * @param customFields valeurs soumises (clé du champ → valeur ; null supprime la valeur)
     */
    public record Body(Map<String, Object> customFields) {
    }

    private final ExchangeRequestService requestService;
    private final ExchangeRequestFields requestFields;
    private final ExchangeJwtService exchangeJwtService;

    /**
     * Champs configurables que l'administrateur a ouverts au rôle externe de l'appelant.
     *
     * @param request requête HTTP
     * @return définitions (vide par défaut : un champ est invisible tant que son rôle n'est pas listé explicitement)
     */
    @GetMapping("/custom-field-definitions")
    @Operation(summary = "Champs configurables ouverts à mon rôle externe")
    public ResponseEntity<List<ExternalFieldDefinition>> definitions(HttpServletRequest request) {
        return ResponseEntity.ok(requestFields.definitionsForExternal(resolveTenantId(request), requestFields.externalRoles()));
    }

    /**
     * Valeurs lisibles d'une de mes demandes.
     *
     * @param id      demande
     * @param request requête HTTP
     * @return valeurs visibles par mon rôle externe
     */
    @GetMapping("/{id}/custom-values")
    @Operation(summary = "Champs configurables de ma demande")
    public ResponseEntity<Map<String, Object>> read(@PathVariable UUID id, HttpServletRequest request) {
        return ResponseEntity.ok(requestService.getCustomFieldsAsExternal(id, externalUserId(request), resolveTenantId(request)));
    }

    /**
     * Modifie les valeurs d'une de mes demandes (brouillon ou information complémentaire demandée).
     *
     * @param id      demande
     * @param body    valeurs soumises
     * @param request requête HTTP
     * @return valeurs visibles après modification
     */
    @PutMapping("/{id}/custom-values")
    @Operation(summary = "Modifier les champs configurables de ma demande", description = "409 si la demande n'est plus modifiable")
    public ResponseEntity<Map<String, Object>> write(@PathVariable UUID id, @RequestBody Body body, HttpServletRequest request) {
        return ResponseEntity.ok(requestService.updateCustomFieldsAsExternal(id, externalUserId(request),
            resolveTenantId(request), body.customFields()));
    }

    private UUID externalUserId(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        String token = StringUtils.hasText(header) && header.startsWith("Bearer ") ? header.substring(7) : "";
        return exchangeJwtService.extractExternalUserId(token);
    }

    private String resolveTenantId(HttpServletRequest request) {
        String tenantId = TenantContext.getTenantId();
        return StringUtils.hasText(tenantId) ? tenantId : request.getHeader("X-Tenant-ID");
    }
}
