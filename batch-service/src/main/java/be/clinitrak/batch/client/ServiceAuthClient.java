package be.clinitrak.batch.client;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Authentification du batch-service auprès d'auth-service (client credentials) : liste des tenants, jetons de
 * service par tenant (mis en cache jusqu'à 30 s avant expiration) et destinataires par rôle.
 * Le secret vient de {@code clinitrak.service-auth.client-secret} (variable {@code SERVICE_CLIENT_SECRET}).
 */
@Slf4j
@Component
public class ServiceAuthClient {

    /** Tenant actif et ses modules effectifs. */
    public record TenantInfo(UUID id, String slug, List<String> modules) {
    }

    /** Destinataire de notification. */
    public record Recipient(UUID userId, String email) {
    }

    private record CachedToken(String token, Instant expiresAt) {
    }

    private final RestClient rest;
    private final String clientId;
    private final String clientSecret;
    private final Map<UUID, CachedToken> cache = new ConcurrentHashMap<>();

    /**
     * @param authUrl      URL d'auth-service
     * @param clientId     identifiant de ce service
     * @param clientSecret secret de ce service
     */
    public ServiceAuthClient(@Value("${clinitrak.services.auth-service.url}") String authUrl,
                             @Value("${clinitrak.service-auth.client-id}") String clientId,
                             @Value("${clinitrak.service-auth.client-secret:}") String clientSecret) {
        this.rest = RestClient.builder().baseUrl(authUrl).build();
        this.clientId = clientId;
        this.clientSecret = clientSecret;
    }

    /** @return tenants actifs avec leurs modules effectifs */
    public List<TenantInfo> tenants() {
        return rest.post().uri("/internal/v1/service-tenants")
            .body(Map.of("clientId", clientId, "clientSecret", clientSecret))
            .retrieve().body(new ParameterizedTypeReference<List<TenantInfo>>() { });
    }

    /**
     * @param tenantId tenant
     * @param role     rôle (ex. ROLE_PHARMACIST)
     * @return utilisateurs actifs du rôle
     */
    public List<Recipient> recipients(UUID tenantId, String role) {
        return rest.post().uri("/internal/v1/service-recipients")
            .body(Map.of("clientId", clientId, "clientSecret", clientSecret, "tenantId", tenantId, "role", role))
            .retrieve().body(new ParameterizedTypeReference<List<Recipient>>() { });
    }

    /**
     * @param tenantId tenant visé
     * @return valeur de l'en-tête Authorization ({@code Bearer ...}) pour ce tenant
     */
    public String bearer(UUID tenantId) {
        CachedToken cached = cache.get(tenantId);
        if (cached == null || cached.expiresAt().isBefore(Instant.now().plusSeconds(30))) {
            Map<?, ?> r = rest.post().uri("/internal/v1/service-token")
                .body(Map.of("clientId", clientId, "clientSecret", clientSecret, "tenantId", tenantId))
                .retrieve().body(Map.class);
            cached = new CachedToken((String) r.get("accessToken"),
                Instant.now().plusSeconds(((Number) r.get("expiresInSeconds")).longValue()));
            cache.put(tenantId, cached);
        }
        return "Bearer " + cached.token();
    }
}
