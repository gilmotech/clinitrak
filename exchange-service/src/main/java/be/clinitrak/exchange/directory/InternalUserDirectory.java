package be.clinitrak.exchange.directory;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Annuaire des utilisateurs internes, lu auprès d'auth-service avec l'identité de service d'exchange
 * ({@code POST /internal/v1/service-user}). Appelé uniquement lors d'une attribution (jamais en lecture) : il valide
 * que l'utilisateur est actif et du même tenant, fournit son nom affichable et son adresse de notification.
 */
@Component
public class InternalUserDirectory {

    /** Utilisateur interne résolu. L'adresse sert uniquement à notifier : elle n'est ni stockée ni exposée. */
    public record UserInfo(UUID userId, String email, String displayName) {
    }

    /** Destinataire de notification (utilisateur actif d'un rôle). */
    public record Recipient(UUID userId, String email) {
    }

    private final RestClient rest;
    private final String clientId;
    private final String clientSecret;

    /**
     * @param authUrl      URL d'auth-service
     * @param clientId     identifiant de service d'exchange
     * @param clientSecret secret de service d'exchange
     */
    @Autowired
    public InternalUserDirectory(@Value("${clinitrak.services.auth-service.url}") String authUrl,
                                 @Value("${clinitrak.service-auth.client-id}") String clientId,
                                 @Value("${clinitrak.service-auth.client-secret:}") String clientSecret) {
        this(RestClient.builder().baseUrl(authUrl).build(), clientId, clientSecret);
    }

    InternalUserDirectory(RestClient rest, String clientId, String clientSecret) {
        this.rest = rest;
        this.clientId = clientId;
        this.clientSecret = clientSecret;
    }

    /**
     * @param tenantId tenant de l'appelant (UUID)
     * @param userId   utilisateur recherché
     * @return l'utilisateur, ou vide s'il n'est pas un utilisateur actif de ce tenant
     * @throws IllegalStateException si auth-service est injoignable ou refuse l'identité de service
     */
    public Optional<UserInfo> find(UUID tenantId, UUID userId) {
        try {
            return Optional.ofNullable(rest.post().uri("/internal/v1/service-user")
                .body(Map.of("clientId", clientId, "clientSecret", clientSecret, "tenantId", tenantId, "userId", userId))
                .retrieve().body(UserInfo.class));
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().isSameCodeAs(HttpStatus.NOT_FOUND)) {
                return Optional.empty();
            }
            throw new IllegalStateException("Annuaire des utilisateurs indisponible (HTTP " + e.getStatusCode().value() + ")", e);
        } catch (Exception e) {
            throw new IllegalStateException("Annuaire des utilisateurs indisponible", e);
        }
    }

    /**
     * Utilisateurs actifs d'un rôle dans un tenant (destinataires de notification).
     *
     * @param tenantId tenant (UUID)
     * @param role     rôle (ex. {@code ROLE_CE_SECRETARY})
     * @return destinataires
     * @throws IllegalStateException si auth-service est injoignable ou refuse l'identité de service
     */
    public java.util.List<Recipient> recipients(UUID tenantId, String role) {
        try {
            java.util.List<Recipient> found = rest.post().uri("/internal/v1/service-recipients")
                .body(Map.of("clientId", clientId, "clientSecret", clientSecret, "tenantId", tenantId, "role", role))
                .retrieve().body(new org.springframework.core.ParameterizedTypeReference<java.util.List<Recipient>>() { });
            return found == null ? java.util.List.of() : found;
        } catch (Exception e) {
            throw new IllegalStateException("Annuaire des utilisateurs indisponible", e);
        }
    }
}
