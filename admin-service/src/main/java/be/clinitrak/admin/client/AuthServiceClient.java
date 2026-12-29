package be.clinitrak.admin.client;

import be.clinitrak.admin.exception.AdminException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Client HTTP vers auth-service, propriétaire des tenants et de leurs modules.
 *
 * <p>Transmet le JWT de la requête en cours (les endpoints cibles exigent {@code ROLE_SUPER_ADMIN}).
 */
@Component
public class AuthServiceClient {

    /**
     * Tenant tel que renvoyé par auth-service.
     *
     * @param id            identifiant du tenant dans auth-service
     * @param slug          identifiant court
     * @param name          nom
     * @param domain        domaine
     * @param contactEmail  email de contact
     * @param active        actif
     * @param activeModules codes des modules effectifs
     */
    public record AuthTenant(UUID id, String slug, String name, String domain, String contactEmail,
                             boolean active, List<String> activeModules) {
    }

    private record CreateBody(String slug, String name, String domain, String contactEmail, Set<String> moduleCodes) {
    }

    /** Invitation créée par auth-service (le lien n'est jamais renvoyé). */
    public record AuthInvitation(UUID id, String email, List<String> roles, boolean emailSent) {
    }

    private record InviteBody(String email, String firstName, String lastName, Set<String> roles) {
    }

    private final RestClient restClient;

    /**
     * @param builder builder RestClient de Spring Boot
     * @param baseUrl URL d'auth-service
     */
    public AuthServiceClient(RestClient.Builder builder,
                             @Value("${clinitrak.services.auth-service.url:http://localhost:8081}") String baseUrl) {
        this.restClient = builder.baseUrl(baseUrl).build();
    }

    /**
     * Crée un tenant et ses modules initiaux dans auth-service.
     *
     * @param slug        slug
     * @param name        nom
     * @param domain      domaine (facultatif)
     * @param moduleCodes modules à activer
     * @return le tenant créé
     * @throws AdminException si auth-service refuse ou est injoignable
     */
    public AuthTenant createTenant(String slug, String name, String domain, Set<String> moduleCodes) {
        try {
            return restClient.post().uri("/api/v1/tenants")
                .headers(this::forwardAuthorization)
                .body(new CreateBody(slug, name, domain, null, moduleCodes))
                .retrieve().body(AuthTenant.class);
        } catch (RestClientResponseException e) {
            throw new AdminException("auth-service a refusé la création du tenant (" + e.getStatusCode().value()
                + ") : " + e.getResponseBodyAsString());
        } catch (Exception e) {
            throw new AdminException("auth-service injoignable : " + e.getMessage());
        }
    }

    /**
     * @return tous les tenants d'auth-service avec leurs modules effectifs
     * @throws AdminException si auth-service est injoignable
     */
    /**
     * Crée une invitation dans auth-service (JWT de l'appelant transmis).
     *
     * @param authTenantId tenant d'auth-service
     * @param email        invité
     * @param firstName    prénom
     * @param lastName     nom
     * @param roles        rôles accordés
     * @return invitation créée
     * @throws AdminException si auth-service refuse ou est injoignable
     */
    public AuthInvitation invite(UUID authTenantId, String email, String firstName, String lastName, Set<String> roles) {
        try {
            return restClient.post().uri("/api/v1/tenants/{id}/invitations", authTenantId)
                .headers(this::forwardAuthorization)
                .body(new InviteBody(email, firstName, lastName, roles))
                .retrieve().body(AuthInvitation.class);
        } catch (RestClientResponseException e) {
            throw new AdminException("auth-service a refusé l'invitation (" + e.getStatusCode().value()
                + ") : " + e.getResponseBodyAsString());
        } catch (Exception e) {
            throw new AdminException("auth-service injoignable : " + e.getMessage());
        }
    }

    public List<AuthTenant> listTenants() {
        try {
            List<AuthTenant> result = restClient.get().uri("/api/v1/tenants")
                .headers(this::forwardAuthorization)
                .retrieve().body(new ParameterizedTypeReference<List<AuthTenant>>() { });
            return result != null ? result : List.of();
        } catch (Exception e) {
            throw new AdminException("auth-service injoignable : " + e.getMessage());
        }
    }

    private void forwardAuthorization(HttpHeaders headers) {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            String auth = attrs.getRequest().getHeader(HttpHeaders.AUTHORIZATION);
            if (auth != null) {
                headers.set(HttpHeaders.AUTHORIZATION, auth);
            }
        }
    }
}
