package be.clinitrak.auth.servicetoken;

import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.entity.User;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.domain.repository.UserRepository;
import be.clinitrak.auth.security.JwtService;
import be.clinitrak.auth.service.ModuleEntitlementService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.nio.charset.StandardCharsets;

/**
 * Authentification de service à service (client credentials) : un service prouve son identité par
 * {@code clientId} + secret et reçoit un jeton JWT de courte durée, limité à un tenant et aux rôles de son client.
 *
 * <p>Les échecs sont indiscernables (identifiant inconnu, secret faux, tenant inconnu) et ne journalisent jamais
 * le secret.
 */
@Slf4j
@Service
public class ServiceTokenService {

    /** Valeur de la claim {@code typ} des jetons de service. */
    public static final String SERVICE_TYPE = "service";

    private static final String DUMMY_HASH = "$2a$12$abcdefghijklmnopqrstuuYhVrvYxJ1o8Dk8nZt0yR0vZ3fYk0e3a";

    private final ServiceClientProperties properties;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final TenantRepository tenantRepository;
    private final UserRepository userRepository;
    private final ModuleEntitlementService entitlementService;

    /** Construit le service (injection). */
    public ServiceTokenService(ServiceClientProperties properties, PasswordEncoder passwordEncoder,
                               JwtService jwtService, TenantRepository tenantRepository,
                               UserRepository userRepository, ModuleEntitlementService entitlementService) {
        this.properties = properties;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.tenantRepository = tenantRepository;
        this.userRepository = userRepository;
        this.entitlementService = entitlementService;
    }

    /** Résultat d'émission. */
    public record IssuedToken(String accessToken, long expiresInSeconds) {
    }

    /** Destinataire de notification. */
    public record Recipient(UUID userId, String email) {
    }

    /** Utilisateur actif d'un tenant (affichage et notification : jamais de hash, de rôles ni de verrouillage). */
    public record UserSummary(UUID userId, String email, String displayName) {
    }

    /** Tenant actif avec ses modules effectifs. */
    public record TenantInfo(UUID id, String slug, List<String> modules) {
    }

    /**
     * Émet un jeton de service pour un tenant.
     *
     * @param clientId     identifiant du service
     * @param clientSecret secret du service
     * @param tenantId     tenant visé
     * @return le jeton, ou vide si les identifiants sont refusés ou le tenant inconnu/inactif
     */
    public java.util.Optional<IssuedToken> issue(String clientId, String clientSecret, UUID tenantId) {
        var client = authenticate(clientId, clientSecret);
        var tenant = tenantRepository.findById(tenantId).filter(Tenant::isActive);
        if (client.isEmpty() || tenant.isEmpty()) {
            return java.util.Optional.empty();
        }
        Map<String, Object> claims = new HashMap<>();
        claims.put("roles", client.get().roles() == null ? List.of() : client.get().roles());
        claims.put("tenantSlug", tenant.get().getSlug());
        claims.put("typ", SERVICE_TYPE);
        claims.put(JwtService.MODULES_CLAIM, entitlementService.getActiveModuleCodes(tenantId));
        // userId déterministe : les services aval exigent la claim, sans que le service soit un utilisateur
        UUID serviceUserId = UUID.nameUUIDFromBytes(("service:" + clientId).getBytes(StandardCharsets.UTF_8));
        String token = jwtService.generateToken("service:" + clientId, serviceUserId, tenantId, claims,
            properties.ttl() * 1000);
        log.info("Jeton de service émis pour '{}' (tenant {})", clientId, tenantId);
        return java.util.Optional.of(new IssuedToken(token, properties.ttl()));
    }

    /**
     * Liste les tenants actifs et leurs modules effectifs.
     *
     * @return tenants, ou vide si les identifiants sont refusés
     */
    public java.util.Optional<List<TenantInfo>> tenants(String clientId, String clientSecret) {
        if (authenticate(clientId, clientSecret).isEmpty()) {
            return java.util.Optional.empty();
        }
        return java.util.Optional.of(tenantRepository.findAll().stream().filter(Tenant::isActive)
            .map(t -> new TenantInfo(t.getId(), t.getSlug(),
                entitlementService.getActiveModuleCodes(t.getId()).stream().sorted().toList()))
            .toList());
    }

    /**
     * Liste les utilisateurs actifs d'un tenant ayant un rôle donné (destinataires de notifications).
     *
     * @return destinataires, ou vide si les identifiants sont refusés
     */
    public java.util.Optional<List<Recipient>> recipients(String clientId, String clientSecret, UUID tenantId, String role) {
        if (authenticate(clientId, clientSecret).isEmpty()) {
            return java.util.Optional.empty();
        }
        return java.util.Optional.of(userRepository.findActiveByTenantIdAndRole(tenantId, role).stream()
            .map((User u) -> new Recipient(u.getId(), u.getEmail())).toList());
    }

    /**
     * Résout un utilisateur actif d'un tenant par son identifiant. Un utilisateur d'un autre tenant, désactivé ou supprimé
     * est indiscernable d'un identifiant inconnu (vide).
     *
     * @param tenantId tenant de l'appelant
     * @param userId   utilisateur recherché
     * @return l'utilisateur, ou vide s'il n'existe pas dans ce tenant ou n'est pas actif
     */
    public java.util.Optional<UserSummary> user(UUID tenantId, UUID userId) {
        return userRepository.findById(userId)
            .filter(u -> !u.isDeleted() && u.isEnabled() && tenantId.equals(u.getTenantId()))
            .map(u -> new UserSummary(u.getId(), u.getEmail(), (u.getFirstName() + " " + u.getLastName()).trim()));
    }

    /**
     * @param clientId identifiant du service
     * @param secret   secret du service
     * @return vrai si le client de service est reconnu
     */
    public boolean isAuthorized(String clientId, String secret) {
        return authenticate(clientId, secret).isPresent();
    }

    private java.util.Optional<ServiceClientProperties.Client> authenticate(String clientId, String secret) {
        var client = properties.clientsOrEmpty().stream().filter(c -> c.clientId().equals(clientId)).findFirst();
        // Comparaison BCrypt même pour un client inconnu : temps de réponse équivalent
        boolean ok = passwordEncoder.matches(secret == null ? "" : secret,
            client.map(ServiceClientProperties.Client::secretHash).orElse(DUMMY_HASH));
        if (client.isEmpty() || !ok) {
            log.warn("Authentification de service refusée pour '{}'", clientId);
            return java.util.Optional.empty();
        }
        return client;
    }
}
