package be.clinitrak.exchange.service;

import be.clinitrak.exchange.domain.entity.ExchangeDestination;
import be.clinitrak.exchange.domain.repository.ExchangeDestinationRepository;
import be.clinitrak.exchange.dto.ExchangeDestinationAdminResponse;
import be.clinitrak.exchange.dto.ExchangeDestinationCreateRequest;
import be.clinitrak.exchange.dto.ExchangeDestinationPublicResponse;
import be.clinitrak.exchange.dto.ExchangeDestinationUpdateRequest;
import be.clinitrak.exchange.exception.ExchangeException;
import be.clinitrak.exchange.exception.ExchangeNotFoundException;
import be.clinitrak.exchange.tenant.ExchangeTenants;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Destinations d'échange configurables par tenant. Les quatre destinations par défaut (CTC, comité d'éthique, pharmacie,
 * facturation) sont créées au premier accès d'un tenant ; CTC et comité d'éthique sont actives, pharmacie et facturation
 * inactives jusqu'à ce que l'administrateur du tenant les ouvre au portail.
 */
@Slf4j
@Service
public class ExchangeDestinationService {

    /** Destination par défaut quand le demandeur n'en choisit pas (et destination non désactivable). */
    public static final String DEFAULT_CODE = "CTC";

    /**
     * Rôles internes qui peuvent former une file : ceux qui ont accès aux endpoints internes d'exchange-service. SUPER_ADMIN
     * (déjà tout-puissant), ADMIN_TENANT et EXTERNAL n'en font pas partie.
     */
    public static final Set<String> RECIPIENT_ROLES = Set.of(
        "ROLE_CTC_MANAGER", "ROLE_CTC_COORDINATOR", "ROLE_CE_MEMBER", "ROLE_CE_SECRETARY", "ROLE_CE_COORDINATOR",
        "ROLE_CTC_DESK", "ROLE_CTC_CRA", "ROLE_CTC_PM", "ROLE_CTC_COFI", "ROLE_PHARMACIST", "ROLE_INVESTIGATOR");

    private record Default(String code, String label, String description, List<String> roles, boolean active, int order) {
    }

    private static final List<Default> DEFAULTS = List.of(
        new Default("CTC", "Centre de recherche clinique (CTC)", "Demandes traitées par le CTC",
            List.of("ROLE_CTC_MANAGER", "ROLE_CTC_COORDINATOR"), true, 10),
        new Default("ETHICS_COMMITTEE", "Comité d'éthique", "Demandes adressées au comité d'éthique",
            List.of("ROLE_CE_SECRETARY", "ROLE_CE_COORDINATOR"), true, 20),
        new Default("PHARMACY", "Pharmacie", "Demandes adressées à la pharmacie", List.of("ROLE_PHARMACIST"), false, 30),
        new Default("BILLING", "Facturation et comptabilité", "Demandes adressées à la facturation",
            List.of("ROLE_CTC_COFI"), false, 40));

    private final ExchangeDestinationRepository repository;
    private final TransactionTemplate provisioning;
    private final Set<String> provisioned = ConcurrentHashMap.newKeySet();

    /**
     * @param repository destinations
     * @param txManager  gestionnaire de transactions (le provisionnement s'exécute dans sa propre transaction d'écriture)
     */
    public ExchangeDestinationService(ExchangeDestinationRepository repository, PlatformTransactionManager txManager) {
        this.repository = repository;
        this.provisioning = new TransactionTemplate(txManager);
        this.provisioning.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /**
     * Crée les destinations par défaut d'un tenant qui n'en a aucune (idempotent, sans effet une fois fait).
     *
     * @param tenantId UUID canonique du tenant
     */
    public void ensureProvisioned(String tenantId) {
        if (provisioned.contains(tenantId)) {
            return;
        }
        provisioning.executeWithoutResult(status -> {
            if (repository.countByTenantIdAndDeletedFalse(tenantId) == 0) {
                for (Default d : DEFAULTS) {
                    ExchangeDestination e = new ExchangeDestination();
                    e.setTenantId(tenantId);
                    e.setCode(d.code());
                    e.setLabel(d.label());
                    e.setDescription(d.description());
                    e.setRecipientRoles(d.roles());
                    e.setActive(d.active());
                    e.setSortOrder(d.order());
                    repository.save(e);
                }
                log.info("Destinations d'échange par défaut créées pour un tenant");
            }
        });
        provisioned.add(tenantId);
    }

    /**
     * @param tenantId UUID canonique
     * @param code     code de destination
     * @return la destination (active ou non), si elle existe dans ce tenant
     */
    public Optional<ExchangeDestination> find(String tenantId, String code) {
        if (code == null || !isUuid(tenantId)) {
            return Optional.empty();   // ancienne donnée rattachée à un slug : pas de destinations
        }
        ensureProvisioned(tenantId);
        return repository.findByTenantIdAndCodeAndDeletedFalse(tenantId, code);
    }

    /**
     * @param tenantId UUID canonique
     * @param code     code de destination
     * @return les rôles de sa file ; vide si la destination est inconnue
     */
    public Set<String> recipientRoles(String tenantId, String code) {
        return find(tenantId, code).map(d -> Set.copyOf(d.getRecipientRoles())).orElse(Set.of());
    }

    /**
     * @param tenantId UUID canonique
     * @return rôles destinataires de chaque destination du tenant, par code
     */
    public java.util.Map<String, Set<String>> rolesByCode(String tenantId) {
        ensureProvisioned(tenantId);
        java.util.Map<String, Set<String>> map = new java.util.HashMap<>();
        repository.findByTenantIdAndDeletedFalseOrderBySortOrderAscLabelAsc(tenantId)
            .forEach(d -> map.put(d.getCode(), Set.copyOf(d.getRecipientRoles())));
        return map;
    }

    /**
     * @param tenantId UUID canonique
     * @param code     code de destination
     * @return le libellé affiché ; à défaut le code lui-même
     */
    public String labelOf(String tenantId, String code) {
        return find(tenantId, code).map(ExchangeDestination::getLabel).orElse(code);
    }

    /**
     * Valide la destination choisie par un demandeur.
     *
     * @param requested code choisi (vide = CTC)
     * @param tenantId  UUID canonique
     * @return le code retenu
     * @throws ExchangeException 400 si la destination est inconnue ou inactive dans ce tenant
     */
    public String resolveForCreate(String requested, String tenantId) {
        String code = requested == null || requested.isBlank() ? DEFAULT_CODE : requested.trim().toUpperCase(Locale.ROOT);
        ExchangeDestination d = find(tenantId, code).filter(ExchangeDestination::isActive)
            .orElseThrow(() -> new ExchangeException("Destination inconnue ou inactive : " + sanitize(code), HttpStatus.BAD_REQUEST));
        return d.getCode();
    }

    /**
     * @param tenantId UUID canonique
     * @return destinations actives du tenant pour le portail (sans rôles internes)
     */
    public List<ExchangeDestinationPublicResponse> listActive(String tenantId) {
        ensureProvisioned(tenantId);
        return repository.findByTenantIdAndDeletedFalseOrderBySortOrderAscLabelAsc(tenantId).stream()
            .filter(ExchangeDestination::isActive)
            .map(d -> new ExchangeDestinationPublicResponse(d.getCode(), d.getLabel(), d.getDescription())).toList();
    }

    /**
     * @param tenantId UUID canonique
     * @return toutes les destinations du tenant (administration)
     */
    public List<ExchangeDestinationAdminResponse> listAll(String tenantId) {
        ensureProvisioned(tenantId);
        return repository.findByTenantIdAndDeletedFalseOrderBySortOrderAscLabelAsc(tenantId).stream().map(this::toAdmin).toList();
    }

    /**
     * Crée une destination.
     *
     * @param req      données
     * @param tenantId UUID canonique
     * @return la destination créée
     * @throws ExchangeException 409 si le code existe déjà dans le tenant, 400 si un rôle n'est pas autorisé
     */
    @Transactional
    public ExchangeDestinationAdminResponse create(ExchangeDestinationCreateRequest req, String tenantId) {
        ensureProvisioned(tenantId);
        if (repository.findByTenantIdAndCodeAndDeletedFalse(tenantId, req.code()).isPresent()) {
            throw new ExchangeException("Le code " + req.code() + " existe déjà", HttpStatus.CONFLICT);
        }
        ExchangeDestination d = new ExchangeDestination();
        d.setTenantId(tenantId);
        d.setCode(req.code());
        d.setLabel(req.label().trim());
        d.setDescription(blankToNull(req.description()));
        d.setRecipientRoles(validRoles(req.recipientRoles()));
        d.setSortOrder(req.sortOrder() == null ? 0 : req.sortOrder());
        d.setActive(req.active() == null || req.active());
        return toAdmin(repository.save(d));
    }

    /**
     * Modifie une destination (le code ne change pas).
     *
     * @param id       destination
     * @param req      nouvelles valeurs
     * @param tenantId UUID canonique
     * @return la destination modifiée
     * @throws ExchangeNotFoundException si elle n'existe pas dans ce tenant
     * @throws ExchangeException         409 si on désactive CTC, 400 si un rôle n'est pas autorisé
     */
    @Transactional
    public ExchangeDestinationAdminResponse update(UUID id, ExchangeDestinationUpdateRequest req, String tenantId) {
        ExchangeDestination d = repository.findByIdAndTenantIdAndDeletedFalse(id, tenantId)
            .orElseThrow(() -> new ExchangeNotFoundException("Destination d'échange", id));
        if (DEFAULT_CODE.equals(d.getCode()) && !req.active()) {
            throw new ExchangeException("La destination CTC ne peut pas être désactivée", HttpStatus.CONFLICT);
        }
        d.setLabel(req.label().trim());
        d.setDescription(blankToNull(req.description()));
        d.setRecipientRoles(validRoles(req.recipientRoles()));
        d.setSortOrder(req.sortOrder());
        d.setActive(req.active());
        return toAdmin(repository.save(d));
    }

    private static boolean isUuid(String s) {
        try {
            UUID.fromString(s);
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    private static List<String> validRoles(List<String> input) {
        List<String> roles = input.stream().map(r -> r.trim().toUpperCase(Locale.ROOT))
            .map(r -> r.startsWith("ROLE_") ? r : "ROLE_" + r).distinct().toList();
        for (String r : roles) {
            if (!RECIPIENT_ROLES.contains(r)) {
                throw new ExchangeException("Rôle destinataire non autorisé : " + sanitize(r), HttpStatus.BAD_REQUEST);
            }
        }
        return roles;
    }

    private ExchangeDestinationAdminResponse toAdmin(ExchangeDestination d) {
        return new ExchangeDestinationAdminResponse(d.getId(), d.getCode(), d.getLabel(), d.getDescription(),
            d.getRecipientRoles(), d.isActive(), d.getSortOrder());
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    /** Valeur renvoyée dans un message d'erreur : bornée et sans retour à la ligne. */
    private static String sanitize(String s) {
        String t = s.replaceAll("[\\r\\n]", " ");
        return t.length() > 60 ? t.substring(0, 60) : t;
    }
}
