package be.clinitrak.exchange.controller;

import be.clinitrak.exchange.dto.ExchangeOpinionCreateRequest;
import be.clinitrak.exchange.dto.ExchangeOpinionResponse;
import be.clinitrak.exchange.security.JwtService;
import be.clinitrak.exchange.service.ExchangeOpinionService;
import be.clinitrak.exchange.tenant.TenantContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * Avis officiels du comité d'éthique sur une demande d'échange transmise au CE (attribuée à un secrétaire ou coordinateur CE).
 *
 * <ul>
 *   <li>{@code POST}: SUPER_ADMIN et les rôles de file (CE_SECRETARY, CE_COORDINATOR, PHARMACIST, ...) pour une demande de la file de leur destination ou qui leur est attribuée ; jamais CTC_MANAGER / CTC_COORDINATOR</li>
 *   <li>{@code GET}: CTC_MANAGER, CTC_COORDINATOR, CE_MEMBER, SUPER_ADMIN (toute demande) ; les rôles de file pour les demandes qui les concernent</li>
 * </ul>
 * Une demande inconnue ou attribuée à quelqu'un d'autre est un 404, comme pour la messagerie.
 */
@RestController
@RequestMapping("/api/v1/exchange/requests/{id}/opinions")
@RequiredArgsConstructor
@Tag(name = "Exchange Opinions", description = "Avis officiels du comité d'éthique")
public class ExchangeOpinionController {

    private final ExchangeOpinionService service;
    private final JwtService jwtService;

    /**
     * Rend un avis officiel (immuable) sur la demande.
     *
     * @param id      demande
     * @param body    sens et motivation
     * @param request requête HTTP (identifie l'auteur)
     * @param auth    authentification
     * @return l'avis créé
     */
    @PostMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','CE_SECRETARY','CE_COORDINATOR','CTC_DESK','CTC_CRA','CTC_PM','CTC_COFI','PHARMACIST','INVESTIGATOR')")
    @Operation(summary = "Rendre un avis officiel du comité",
        description = "404 si la demande n'est pas attribuée à l'appelant ; 409 si elle est en brouillon, acceptée ou rejetée")
    public ResponseEntity<ExchangeOpinionResponse> create(@PathVariable UUID id, @Valid @RequestBody ExchangeOpinionCreateRequest body,
                                                          HttpServletRequest request, Authentication auth) {
        return ResponseEntity.status(201).body(service.create(id, body.verdict(), body.comment(), callerUserId(request),
            hasRole(auth, "ROLE_SUPER_ADMIN"), rolesOf(auth), TenantContext.getTenantId()));
    }

    /**
     * Historique des avis, du plus ancien au plus récent.
     *
     * @param id      demande
     * @param request requête HTTP (identifie l'appelant)
     * @param auth    authentification
     * @return avis
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('CTC_MANAGER','CTC_COORDINATOR','SUPER_ADMIN','CE_MEMBER','CE_SECRETARY','CE_COORDINATOR','CTC_DESK','CTC_CRA','CTC_PM','CTC_COFI','PHARMACIST','INVESTIGATOR')")
    @Operation(summary = "Avis du comité sur une demande")
    public ResponseEntity<List<ExchangeOpinionResponse>> list(@PathVariable UUID id, HttpServletRequest request, Authentication auth) {
        boolean any = hasRole(auth, "ROLE_CTC_MANAGER") || hasRole(auth, "ROLE_CTC_COORDINATOR") || hasRole(auth, "ROLE_SUPER_ADMIN")
            || hasRole(auth, "ROLE_CE_MEMBER");
        return ResponseEntity.ok(service.list(id, callerUserId(request), any, rolesOf(auth), TenantContext.getTenantId()));
    }

    private static java.util.Set<String> rolesOf(Authentication auth) {
        return auth.getAuthorities().stream().map(a -> a.getAuthority()).collect(java.util.stream.Collectors.toSet());
    }

    private static boolean hasRole(Authentication auth, String role) {
        return auth.getAuthorities().stream().anyMatch(a -> role.equals(a.getAuthority()));
    }

    private UUID callerUserId(HttpServletRequest request) {
        try {
            String header = request.getHeader("Authorization");
            return StringUtils.hasText(header) && header.startsWith("Bearer ") ? jwtService.extractUserId(header.substring(7)) : null;
        } catch (RuntimeException e) {
            return null;
        }
    }
}
