package be.clinitrak.exchange.module;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Annuaire des modules par tenant, lu auprès d'auth-service avec l'identité de service d'exchange
 * ({@code POST /internal/v1/service-tenants}) et mis en cache 60 secondes.
 *
 * <p>Les utilisateurs externes n'ont pas de tenant dans leur JWT (ADR-002) : le tenant d'une requête vient de
 * {@code X-Tenant-ID} ou du sous-domaine, et ses modules sont donc résolus ici.
 */
@Slf4j
@Component
public class TenantModuleDirectory {

    private static final long CACHE_SECONDS = 60;

    /** Tenant et modules, tels que renvoyés par auth-service. */
    public record TenantInfo(UUID id, String slug, List<String> modules) {
    }

    private final RestClient rest;
    private final String clientId;
    private final String clientSecret;
    private final Clock clock;
    private volatile Instant loadedAt = Instant.MIN;
    private volatile Map<String, List<String>> bySlugOrId = Map.of();
    private volatile Map<String, TenantInfo> infos = Map.of();

    /**
     * @param authUrl      URL d'auth-service
     * @param clientId     identifiant de service d'exchange
     * @param clientSecret secret de service d'exchange
     */
    @Autowired
    public TenantModuleDirectory(@Value("${clinitrak.services.auth-service.url}") String authUrl,
                                 @Value("${clinitrak.service-auth.client-id}") String clientId,
                                 @Value("${clinitrak.service-auth.client-secret:}") String clientSecret) {
        this(RestClient.builder().baseUrl(authUrl).build(), clientId, clientSecret, Clock.systemUTC());
    }

    TenantModuleDirectory(RestClient rest, String clientId, String clientSecret, Clock clock) {
        this.rest = rest;
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.clock = clock;
    }

    /**
     * @param tenantKey slug ou UUID du tenant
     * @return ses modules effectifs ; vide si le tenant est inconnu
     * @throws IllegalStateException si auth-service est injoignable ou refuse l'identité de service
     */
    public List<String> modulesOf(String tenantKey) {
        refreshIfStale();
        return bySlugOrId.getOrDefault(tenantKey.toLowerCase(), List.of());
    }

    /**
     * Identifiant canonique (UUID) d'un tenant : les définitions de champs configurables sont créées par les
     * administrateurs sous l'UUID du tenant (jeton interne), alors qu'un externe désigne son tenant par son slug.
     *
     * @param tenantKey slug ou UUID du tenant
     * @return l'UUID du tenant, ou vide si le tenant est inconnu
     * @throws IllegalStateException si auth-service est injoignable ou refuse l'identité de service
     */
    public java.util.Optional<String> canonicalIdOf(String tenantKey) {
        return infoOf(tenantKey).map(t -> t.id().toString());
    }

    /**
     * Tenant (UUID, slug, modules) désigné par un slug ou un UUID.
     *
     * @param tenantKey slug ou UUID du tenant (insensible à la casse)
     * @return le tenant, ou vide si inconnu ou si la clé est vide
     * @throws IllegalStateException si auth-service est injoignable ou refuse l'identité de service
     */
    public java.util.Optional<TenantInfo> infoOf(String tenantKey) {
        if (tenantKey == null || tenantKey.isBlank()) {
            return java.util.Optional.empty();
        }
        refreshIfStale();
        return java.util.Optional.ofNullable(infos.get(tenantKey.trim().toLowerCase()));
    }

    private synchronized void refreshIfStale() {
        if (loadedAt.plusSeconds(CACHE_SECONDS).isAfter(clock.instant())) {
            return;
        }
        try {
            List<TenantInfo> tenants = rest.post().uri("/internal/v1/service-tenants")
                .body(Map.of("clientId", clientId, "clientSecret", clientSecret))
                .retrieve().body(new ParameterizedTypeReference<List<TenantInfo>>() { });
            Map<String, List<String>> map = new HashMap<>();
            Map<String, TenantInfo> byKey = new HashMap<>();
            for (TenantInfo t : tenants) {
                byKey.put(t.slug().toLowerCase(), t);
                byKey.put(t.id().toString(), t);
                map.put(t.slug().toLowerCase(), t.modules());
                map.put(t.id().toString(), t.modules());
            }
            bySlugOrId = map;
            infos = byKey;
            loadedAt = clock.instant();
        } catch (Exception e) {
            // Pas de cache périmé : on refuse plutôt que d'accorder un droit qu'on ne peut plus vérifier
            bySlugOrId = Map.of();
            infos = Map.of();
            throw new IllegalStateException("Annuaire des modules indisponible : " + e.getMessage(), e);
        }
    }
}
