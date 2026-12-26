package be.clinitrak.auth.servicetoken;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/**
 * Clients de service autorisés à obtenir un jeton ({@code clinitrak.security.service-auth}).
 *
 * <p>Le secret n'est jamais stocké en clair : {@code secretHash} est un hash BCrypt (généré à l'installation).
 *
 * @param clients liste des clients de service (vide par défaut : aucun service ne peut s'authentifier)
 * @param tokenTtlSeconds durée de vie des jetons de service, en secondes (défaut 300)
 */
@ConfigurationProperties(prefix = "clinitrak.security.service-auth")
public record ServiceClientProperties(List<Client> clients, Long tokenTtlSeconds) {

    /**
     * Client de service.
     *
     * @param clientId   identifiant (ex. {@code batch-service})
     * @param secretHash hash BCrypt du secret
     * @param roles      rôles portés par ses jetons (ex. {@code ROLE_SERVICE_BATCH}) : leurs droits, rien de plus
     */
    public record Client(String clientId, String secretHash, List<String> roles) {
    }

    /** @return clients, jamais null */
    public List<Client> clientsOrEmpty() {
        return clients == null ? List.of() : clients;
    }

    /** @return durée de vie effective en secondes */
    public long ttl() {
        return tokenTtlSeconds == null ? 300 : tokenTtlSeconds;
    }
}
