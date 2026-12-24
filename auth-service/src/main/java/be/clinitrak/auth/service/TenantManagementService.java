package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.AppModule;
import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.repository.AppModuleRepository;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.dto.TenantCreateRequest;
import be.clinitrak.auth.dto.TenantModuleRequest;
import be.clinitrak.auth.dto.TenantResponse;
import be.clinitrak.auth.exception.ConflictException;
import be.clinitrak.auth.exception.InvalidRequestException;
import be.clinitrak.auth.license.DeploymentProperties;
import be.clinitrak.auth.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Gestion des tenants : auth-service est le propriétaire unique des tenants et de leurs modules.
 * admin-service lui délègue la création et la lecture.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TenantManagementService {

    private final TenantRepository tenantRepository;
    private final AppModuleRepository moduleRepository;
    private final ModuleEntitlementService entitlementService;
    private final DeploymentProperties deploymentProperties;

    /**
     * Crée un tenant et active ses modules initiaux (parents avant enfants), en une seule transaction.
     *
     * @param request données du tenant
     * @return le tenant créé avec ses modules effectifs
     * @throws InvalidRequestException   si le slug existe déjà
     * @throws ResourceNotFoundException si un code de module est inconnu
     */
    @Transactional
    public TenantResponse create(TenantCreateRequest request) {
        if (deploymentProperties.onPremise()) {
            throw new ConflictException("Installation locale : le tenant est créé à partir de la licence");
        }
        if (tenantRepository.existsBySlug(request.slug())) {
            throw new InvalidRequestException("Le slug '" + request.slug() + "' est déjà utilisé");
        }
        Tenant tenant = tenantRepository.save(Tenant.builder()
            .slug(request.slug()).name(request.name()).domain(request.domain())
            .contactEmail(request.contactEmail()).build());

        Set<String> codes = request.moduleCodes() != null ? request.moduleCodes() : Set.of();
        Map<String, AppModule> catalog = moduleRepository.findAll().stream()
            .collect(Collectors.toMap(AppModule::getCode, Function.identity()));
        for (String code : codes) {
            if (!catalog.containsKey(code)) {
                throw new ResourceNotFoundException("Module inconnu : " + code);
            }
        }
        List<String> ordered = codes.stream()
            .sorted(Comparator.comparing((String c) -> catalog.get(c).getParentCode() != null).thenComparing(c -> c))
            .toList();
        for (String code : ordered) {
            entitlementService.setEntitlement(tenant.getId(), code, new TenantModuleRequest(true, null, null, null));
        }
        log.info("Tenant créé : slug={}, id={}, modules={}", tenant.getSlug(), tenant.getId(), ordered);
        return toResponse(tenant);
    }

    /**
     * @return tous les tenants avec leurs modules effectifs
     */
    @Transactional(readOnly = true)
    public List<TenantResponse> list() {
        return tenantRepository.findAll().stream()
            .filter(t -> !t.isDeleted())
            .sorted(Comparator.comparing(Tenant::getName))
            .map(this::toResponse)
            .toList();
    }

    private TenantResponse toResponse(Tenant t) {
        return new TenantResponse(t.getId(), t.getSlug(), t.getName(), t.getDomain(), t.getContactEmail(),
            t.isActive(), entitlementService.getActiveModuleCodes(t.getId()));
    }
}
