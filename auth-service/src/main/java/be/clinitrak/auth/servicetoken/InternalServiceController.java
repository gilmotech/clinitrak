package be.clinitrak.auth.servicetoken;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Endpoints réservés aux services de la plateforme (réseau interne). Le gateway n'expose <b>aucune</b> route
 * {@code /internal/**} : ils ne sont joignables que de service à service. L'authentification se fait par
 * identifiants de client dans le corps ; toute erreur répond 401 sans détail.
 */
@RestController
@RequestMapping("/internal/v1")
@RequiredArgsConstructor
public class InternalServiceController {

    private final ServiceTokenService service;

    /**
     * Identifiants d'un service.
     *
     * @param clientId     identifiant
     * @param clientSecret secret
     */
    public record Credentials(@NotBlank String clientId, @NotBlank String clientSecret) {
    }

    /** Demande de jeton pour un tenant. */
    public record TokenRequest(@NotBlank String clientId, @NotBlank String clientSecret, @NotNull UUID tenantId) {
    }

    /** Demande de destinataires par rôle. */
    public record RecipientsRequest(@NotBlank String clientId, @NotBlank String clientSecret,
                                    @NotNull UUID tenantId, @NotBlank String role) {
    }

    /**
     * Émet un jeton de service (5 minutes par défaut) pour un tenant.
     *
     * @param request identifiants et tenant
     * @return {@code {accessToken, expiresInSeconds}} ou 401
     */
    @PostMapping("/service-token")
    public ResponseEntity<?> token(@Valid @RequestBody TokenRequest request) {
        return service.issue(request.clientId(), request.clientSecret(), request.tenantId())
            .<ResponseEntity<?>>map(ResponseEntity::ok).orElseGet(InternalServiceController::unauthorized);
    }

    /**
     * Liste les tenants actifs avec leurs modules (pour les traitements planifiés par tenant).
     *
     * @param credentials identifiants du service
     * @return tenants ou 401
     */
    @PostMapping("/service-tenants")
    public ResponseEntity<?> tenants(@Valid @RequestBody Credentials credentials) {
        return service.tenants(credentials.clientId(), credentials.clientSecret())
            .<ResponseEntity<?>>map(ResponseEntity::ok).orElseGet(InternalServiceController::unauthorized);
    }

    /**
     * Liste les destinataires (utilisateurs actifs) d'un rôle dans un tenant.
     *
     * @param request identifiants, tenant et rôle
     * @return destinataires ou 401
     */
    @PostMapping("/service-recipients")
    public ResponseEntity<?> recipients(@Valid @RequestBody RecipientsRequest request) {
        return service.recipients(request.clientId(), request.clientSecret(), request.tenantId(), request.role())
            .<ResponseEntity<?>>map(ResponseEntity::ok).orElseGet(InternalServiceController::unauthorized);
    }

    /** Demande d'un utilisateur par identifiant. */
    public record UserRequest(@NotBlank String clientId, @NotBlank String clientSecret,
                              @NotNull UUID tenantId, @NotNull UUID userId) {
    }

    /**
     * Résout un utilisateur actif d'un tenant (validation d'une attribution, nom affichable, adresse de notification).
     *
     * @param request identifiants, tenant et utilisateur
     * @return {@code {userId, email, displayName}}, 404 si l'utilisateur n'est pas un utilisateur actif de ce tenant, ou 401
     */
    @PostMapping("/service-user")
    public ResponseEntity<?> user(@Valid @RequestBody UserRequest request) {
        if (!service.isAuthorized(request.clientId(), request.clientSecret())) {
            return unauthorized();
        }
        return service.user(request.tenantId(), request.userId())
            .<ResponseEntity<?>>map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.notFound().build());
    }

    private static ResponseEntity<List<Object>> unauthorized() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
    }
}
