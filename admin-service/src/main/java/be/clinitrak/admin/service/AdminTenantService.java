package be.clinitrak.admin.service;

import be.clinitrak.admin.domain.entity.AdminTenant;
import be.clinitrak.admin.domain.entity.SystemAuditLog;
import be.clinitrak.admin.client.AuthServiceClient;
import be.clinitrak.admin.domain.enums.SubscriptionType;
import be.clinitrak.admin.domain.enums.TenantStatus;
import be.clinitrak.admin.domain.repository.AdminTenantRepository;
import be.clinitrak.admin.domain.repository.SystemAuditLogRepository;
import be.clinitrak.admin.dto.TenantConfigUpdateRequest;
import be.clinitrak.admin.dto.TenantConfiguration;
import be.clinitrak.admin.dto.TenantCreateRequest;
import be.clinitrak.admin.dto.TenantResponse;
import be.clinitrak.admin.dto.TenantStatisticsResponse;
import be.clinitrak.admin.dto.UserInviteRequest;
import be.clinitrak.admin.dto.UserInviteResponse;
import be.clinitrak.admin.exception.AdminException;
import be.clinitrak.admin.exception.AdminNotFoundException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Service métier pour la gestion des tenants dans le admin-service.
 *
 * <p>Responsabilités :
 * <ul>
 *   <li>CRUD des tenants avec validation de l'unicité du slug</li>
 *   <li>Mise à jour de la configuration JSONB</li>
 *   <li>Invitation d'utilisateurs (délégation simulée vers l'auth-service)</li>
 *   <li>Calcul de statistiques d'utilisation par tenant</li>
 * </ul>
 *
 * <p>Toutes les opérations d'écriture sont tracées dans {@link SystemAuditLog}.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminTenantService {

    private final AdminTenantRepository tenantRepository;
    private final SystemAuditLogRepository auditLogRepository;
    private final ObjectMapper objectMapper;
    private final AuthServiceClient authServiceClient;

    /** Module activé par défaut à la création si aucun n'est demandé. */
    private static final String DEFAULT_MODULE = "CTC";
    /** Code du module de gestion des études (CTC). */
    private static final String STUDY_MODULE = "CTC";

    /**
     * Crée un nouveau tenant dans la plateforme.
     *
     * <p>Valide l'unicité du slug avant la création.
     * Active les modules par défaut si aucun n'est spécifié.
     *
     * @param request DTO de création du tenant
     * @return représentation du tenant créé
     * @throws AdminException si le slug est déjà utilisé
     */
    @Transactional
    public TenantResponse createTenant(TenantCreateRequest request) {
        if (tenantRepository.existsBySlugAndDeletedFalse(request.slug())) {
            throw new AdminException("Le slug '" + request.slug() + "' est déjà utilisé par un autre tenant.");
        }

        AdminTenant tenant = new AdminTenant();
        tenant.setName(request.name());
        tenant.setSlug(request.slug());
        tenant.setDomain(request.domain());
        tenant.setSubscriptionType(request.subscriptionType() != null
            ? request.subscriptionType()
            : SubscriptionType.BASIC);
        tenant.setStatus(TenantStatus.ACTIVE);
        tenant.setCreatedAtLocal(LocalDateTime.now());

        // auth-service est propriétaire des tenants et des modules : création déléguée (échec = rien en base ici)
        Set<String> modules = (request.activeModules() != null && !request.activeModules().isEmpty())
            ? request.activeModules()
            : Set.of(DEFAULT_MODULE);
        AuthServiceClient.AuthTenant authTenant =
            authServiceClient.createTenant(request.slug(), request.name(), request.domain(), modules);
        tenant.setAuthTenantId(authTenant.id());

        tenant = tenantRepository.save(tenant);

        logAudit("CREATE_TENANT", "AdminTenant", tenant.getId().toString(), null, toJson(tenant), String.valueOf(tenant.getAuthTenantId()));

        log.info("Tenant créé : slug={}, id={}", tenant.getSlug(), tenant.getId());
        return toResponse(tenant, Set.copyOf(authTenant.activeModules()));
    }

    /**
     * Retourne la liste de tous les tenants non supprimés.
     *
     * @return liste des tenants actifs ou inactifs
     */
    public List<TenantResponse> listTenants() {
        Map<UUID, Set<String>> modulesByAuthTenant = fetchModulesByAuthTenant();
        return tenantRepository.findAllByDeletedFalse().stream()
            .map(t -> toResponse(t, modulesFor(t, modulesByAuthTenant)))
            .collect(Collectors.toList());
    }

    /**
     * Met à jour la configuration JSONB d'un tenant existant.
     *
     * @param tenantId UUID du tenant à mettre à jour
     * @param request  DTO contenant les nouveaux paramètres de configuration
     * @return représentation mise à jour du tenant
     * @throws AdminNotFoundException si le tenant n'existe pas
     */
    @Transactional
    public TenantResponse updateConfiguration(UUID tenantId, TenantConfigUpdateRequest request) {
        AdminTenant tenant = findTenantOrThrow(tenantId);
        String oldConfig = tenant.getConfiguration();

        validateConfig(request);
        TenantConfiguration current = readConfiguration(oldConfig);
        // mise à jour partielle : un champ absent conserve sa valeur actuelle (avant, il revenait à la valeur par défaut)
        TenantConfiguration config = new TenantConfiguration(
            request.ceNumberFormat() != null ? request.ceNumberFormat() : current.ceNumberFormat(),
            request.timezone() != null ? request.timezone() : current.timezone(),
            request.defaultLanguage() != null ? request.defaultLanguage() : current.defaultLanguage(),
            request.maxUsers() != null ? request.maxUsers() : current.maxUsers(),
            request.storageQuotaGb() != null ? request.storageQuotaGb() : current.storageQuotaGb(),
            current.enabledFeatures() != null ? current.enabledFeatures() : Map.of()
        );
        tenant.setConfiguration(toJson(config));
        tenant = tenantRepository.save(tenant);

        logAudit("UPDATE_CONFIG", "AdminTenant", tenantId.toString(), oldConfig, tenant.getConfiguration(), String.valueOf(tenant.getAuthTenantId()));

        log.info("Configuration mise à jour pour le tenant : id={}", tenantId);
        return toResponse(tenant, modulesOf(tenant));
    }

    /**
     * Simule l'invitation d'un utilisateur dans un tenant.
     *
     * <p>Délègue à auth-service : création d'un lien d'activation à usage unique envoyé par email ;
     * le compte est créé quand l'invité choisit son mot de passe.
     *
     * @param tenantId UUID du tenant destinataire
     * @param request  DTO contenant les informations de l'invité
     * @return réponse d'invitation avec le statut
     * @throws AdminNotFoundException si le tenant n'existe pas
     */
    @Transactional
    public UserInviteResponse inviteUser(UUID tenantId, UserInviteRequest request) {
        AdminTenant tenant = findTenantOrThrow(tenantId);

        if (tenant.getStatus() == TenantStatus.SUSPENDED) {
            throw new AdminException("Impossible d'inviter un utilisateur dans un tenant suspendu.");
        }

        if (tenant.getAuthTenantId() == null) {
            throw new AdminException("Ce tenant n'est pas rattaché à auth-service (authTenantId absent).");
        }
        AuthServiceClient.AuthInvitation invitation = authServiceClient.invite(
            tenant.getAuthTenantId(), request.email(), request.firstName(), request.lastName(),
            java.util.Set.of(request.role()));

        // Journal d'audit : aucune donnée secrète (le lien reste dans l'email)
        logAudit("INVITE_USER", "User", request.email(), null,
            String.format("{\"role\":\"%s\",\"tenantSlug\":\"%s\",\"emailSent\":%s}",
                request.role(), tenant.getSlug(), invitation.emailSent()), String.valueOf(tenant.getAuthTenantId()));
        log.info("Invitation créée dans le tenant {} (email envoyé : {})", tenant.getSlug(), invitation.emailSent());

        return new UserInviteResponse(request.email(), request.firstName(), request.lastName(), request.role(),
            invitation.emailSent() ? "INVITATION_SENT" : "INVITATION_CREATED_EMAIL_FAILED");
    }

    /**
     * Retourne les statistiques d'utilisation d'un tenant.
     *
     * <p>Les valeurs actuelles sont des métriques simulées. Dans l'architecture
     * finale, elles seront agrégées depuis les services étude, pharmacy, etc.
     *
     * @param tenantId UUID du tenant
     * @return statistiques d'utilisation du tenant
     * @throws AdminNotFoundException si le tenant n'existe pas
     */
    public TenantStatisticsResponse getTenantStatistics(UUID tenantId) {
        AdminTenant tenant = findTenantOrThrow(tenantId);

        // Aucun chiffre inventé : les compteurs (utilisateurs, études, usage par module) ne sont pas encore
        // alimentés par les services propriétaires ; ils valent null tant que ce n'est pas branché.
        return new TenantStatisticsResponse(
            tenant.getId().toString(),
            tenant.getName(),
            null,
            null,
            null,
            Map.of(),
            new java.util.TreeSet<>(modulesOf(tenant))
        );
    }

    // ===== Méthodes privées =====

    /**
     * Recherche un tenant par UUID et lève une exception s'il n'existe pas.
     *
     * @param tenantId UUID du tenant recherché
     * @return tenant trouvé
     * @throws AdminNotFoundException si non trouvé ou supprimé
     */
    private AdminTenant findTenantOrThrow(UUID tenantId) {
        return tenantRepository.findById(tenantId)
            .filter(t -> !t.isDeleted())
            .orElseThrow(() -> new AdminNotFoundException(
                "Tenant introuvable avec l'identifiant : " + tenantId
            ));
    }

    /**
     * Convertit une entité {@link AdminTenant} en DTO {@link TenantResponse}.
     *
     * @param tenant  entité à convertir
     * @param modules codes des modules effectifs (lus dans auth-service)
     * @return DTO de réponse
     */
    private TenantResponse toResponse(AdminTenant tenant, Set<String> modules) {
        return new TenantResponse(
            tenant.getId(),
            tenant.getName(),
            tenant.getSlug(),
            tenant.getDomain(),
            tenant.getLogoUrl(),
            tenant.getAuthTenantId(),
            new java.util.TreeSet<>(modules),
            tenant.getConfiguration(),
            tenant.getSubscriptionType(),
            tenant.getSubscriptionType().getLabel(),
            tenant.getStatus(),
            tenant.getStatus().getLabel(),
            tenant.getCreatedAtLocal()
        );
    }

    /**
     * Trace une action administrative dans le journal d'audit système.
     *
     * @param action     code de l'action (ex: CREATE_TENANT)
     * @param entityType type de l'entité concernée
     * @param entityId   identifiant de l'entité
     * @param oldValue   valeur avant modification (null si création)
     * @param newValue   valeur après modification
     */
    private void logAudit(String action, String entityType, String entityId,
                          String oldValue, String newValue) {
        logAudit(action, entityType, entityId, oldValue, newValue, null);
    }

    private void logAudit(String action, String entityType, String entityId,
                          String oldValue, String newValue, String tenantId) {
        try {
            SystemAuditLog log = new SystemAuditLog();
            log.setAction(action);
            log.setTenantId(tenantId);
            log.setEntityType(entityType);
            log.setEntityId(entityId);
            log.setOldValue(oldValue);
            log.setNewValue(newValue);
            log.setTimestamp(LocalDateTime.now());

            var auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null) {
                log.setUserId(auth.getName());
            }

            auditLogRepository.save(log);
        } catch (Exception e) {
            AdminTenantService.log.error("Journal d'audit non enregistré pour l'action {} : {}", action, e.getMessage());
        }
    }

    /**
     * Sérialise un objet en JSON, retourne null en cas d'erreur.
     *
     * @param object objet à sérialiser
     * @return chaîne JSON ou null
     */
    private String toJson(Object object) {
        try {
            return objectMapper.writeValueAsString(object);
        } catch (JacksonException e) {
            log.warn("Erreur de sérialisation JSON : {}", e.getMessage());
            return null;
        }
    }

    /**
     * Simule un nombre d'utilisateurs pour un tenant (données mockées).
     *
     * @param tenant tenant cible
     * @return nombre simulé d'utilisateurs
     */
    private void validateConfig(TenantConfigUpdateRequest r) {
        if (r.timezone() != null) {
            try {
                java.time.ZoneId.of(r.timezone());
            } catch (java.time.DateTimeException e) {
                throw new AdminException("Fuseau horaire inconnu : " + r.timezone());
            }
        }
        if (r.defaultLanguage() != null && !r.defaultLanguage().matches("[a-z]{2}")) {
            throw new AdminException("Langue invalide (code à deux lettres, ex. fr) : " + r.defaultLanguage());
        }
        if (r.maxUsers() != null && r.maxUsers() < 1) {
            throw new AdminException("maxUsers doit être supérieur à 0");
        }
        if (r.storageQuotaGb() != null && r.storageQuotaGb() < 1) {
            throw new AdminException("storageQuotaGb doit être supérieur à 0");
        }
    }

    private TenantConfiguration readConfiguration(String json) {
        TenantConfiguration defaults = new TenantConfiguration("YYYY/NNNN", "Europe/Brussels", "fr", 50, 10, Map.of());
        if (json == null || json.isBlank()) {
            return defaults;
        }
        try {
            return objectMapper.readValue(json, TenantConfiguration.class);
        } catch (Exception e) {
            log.warn("Configuration de tenant illisible, valeurs par défaut utilisées : {}", e.getMessage());
            return defaults;
        }
    }

    private Map<UUID, Set<String>> fetchModulesByAuthTenant() {
        try {
            return authServiceClient.listTenants().stream().collect(Collectors.toMap(
                AuthServiceClient.AuthTenant::id, t -> Set.copyOf(t.activeModules()), (a, b) -> a));
        } catch (Exception e) {
            log.warn("Modules des tenants indisponibles (auth-service) : {}", e.getMessage());
            return Map.of();
        }
    }

    private Set<String> modulesFor(AdminTenant tenant, Map<UUID, Set<String>> byAuthTenant) {
        return tenant.getAuthTenantId() == null
            ? Set.of()
            : byAuthTenant.getOrDefault(tenant.getAuthTenantId(), Set.of());
    }

    private Set<String> modulesOf(AdminTenant tenant) {
        return modulesFor(tenant, fetchModulesByAuthTenant());
    }
}
