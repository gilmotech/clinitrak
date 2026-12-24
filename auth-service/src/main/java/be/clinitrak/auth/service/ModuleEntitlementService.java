package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.AppModule;
import be.clinitrak.auth.domain.entity.TenantModule;
import be.clinitrak.auth.domain.repository.AppModuleRepository;
import be.clinitrak.auth.domain.repository.TenantModuleRepository;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.dto.ModuleResponse;
import be.clinitrak.auth.dto.TenantModuleRequest;
import be.clinitrak.auth.dto.TenantModuleResponse;
import be.clinitrak.auth.exception.ConflictException;
import be.clinitrak.auth.exception.InvalidRequestException;
import be.clinitrak.auth.license.DeploymentProperties;
import be.clinitrak.auth.exception.ResourceNotFoundException;
import be.clinitrak.auth.mapper.ModuleMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Gestion des droits des tenants sur les modules vendables.
 *
 * <p>Règle : un module est <em>effectif</em> pour un tenant si le module est en vente
 * ({@code modules.active}), le droit est actif et {@code startDate <= aujourd'hui <= endDate}
 * (fin incluse, nulle = sans échéance). « Aujourd'hui » vient de l'horloge applicative.
 *
 * <p>Sous-modules : un module avec {@code parentCode} n'est effectif que si son parent l'est
 * aussi (règle dérivée : désactiver le parent neutralise les enfants sans les modifier).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ModuleEntitlementService {

    private final AppModuleRepository moduleRepository;
    private final TenantModuleRepository tenantModuleRepository;
    private final EntitlementSource entitlementSource;
    private final DeploymentProperties deploymentProperties;
    private final TenantRepository tenantRepository;
    private final ModuleMapper mapper;
    private final Clock clock;

    /**
     * Retourne le catalogue complet des modules.
     *
     * @return modules triés par ordre d'affichage
     */
    @Transactional(readOnly = true)
    public List<ModuleResponse> getCatalog() {
        return moduleRepository.findAllByOrderByDisplayOrderAscCodeAsc().stream()
            .map(mapper::toResponse)
            .toList();
    }

    /**
     * Liste, pour chaque module du catalogue, le droit du tenant (y compris non souscrit).
     *
     * @param tenantId identifiant du tenant
     * @return une ligne par module du catalogue
     * @throws ResourceNotFoundException si le tenant n'existe pas
     */
    @Transactional(readOnly = true)
    public List<TenantModuleResponse> getTenantModules(UUID tenantId) {
        requireTenant(tenantId);
        List<AppModule> catalog = moduleRepository.findAllByOrderByDisplayOrderAscCodeAsc();
        Map<String, TenantModule> byCode = entitlementSource.findByTenantId(tenantId).stream()
            .collect(Collectors.toMap(TenantModule::getModuleCode, Function.identity()));
        Set<String> effective = effectiveCodes(catalog, byCode.values());

        return catalog.stream()
            .map(module -> {
                TenantModule tm = byCode.get(module.getCode());
                if (tm == null) {
                    return new TenantModuleResponse(module.getCode(), module.getName(),
                        false, false, null, null, null);
                }
                return mapper.toResponse(tm, module.getName(), effective.contains(module.getCode()));
            })
            .toList();
    }

    /**
     * Liste les modules effectivement utilisables par le tenant aujourd'hui.
     *
     * @param tenantId identifiant du tenant
     * @return droits effectifs uniquement
     */
    @Transactional(readOnly = true)
    public List<TenantModuleResponse> getEffectiveModules(UUID tenantId) {
        return getTenantModules(tenantId).stream().filter(TenantModuleResponse::effective).toList();
    }

    /**
     * Codes des modules actifs du tenant (contenu de la claim JWT {@code modules}).
     *
     * @param tenantId identifiant du tenant
     * @return codes triés alphabétiquement, liste vide si aucun droit
     */
    @Transactional(readOnly = true)
    public List<String> getActiveModuleCodes(UUID tenantId) {
        return effectiveCodes(moduleRepository.findAll(), entitlementSource.findByTenantId(tenantId))
            .stream().sorted().toList();
    }

    /**
     * Active ou désactive un module pour un tenant (remplacement complet du droit).
     *
     * <p>{@code startDate} absent = aujourd'hui ; {@code endDate} absent = sans échéance ;
     * {@code options} absent = aucune. Une activation est refusée si le module n'est plus en vente,
     * ou si c'est un sous-module dont le parent n'est pas effectif pour ce tenant.
     *
     * @param tenantId   identifiant du tenant
     * @param moduleCode code du module
     * @param request    nouvel état du droit
     * @return le droit enregistré
     * @throws ResourceNotFoundException si tenant ou module inconnu
     * @throws ConflictException         en installation locale (droits issus de la licence)
     * @throws InvalidRequestException   si dates incohérentes ou module retiré de la vente
     */
    @Transactional
    public TenantModuleResponse setEntitlement(UUID tenantId, String moduleCode, TenantModuleRequest request) {
        if (deploymentProperties.onPremise()) {
            throw new ConflictException("Installation locale : les modules dépendent de la licence signée "
                + "(importer une nouvelle licence : POST /api/v1/license)");
        }
        requireTenant(tenantId);
        AppModule module = moduleRepository.findByCode(moduleCode)
            .orElseThrow(() -> new ResourceNotFoundException("Module inconnu : " + moduleCode));

        LocalDate today = LocalDate.now(clock);
        LocalDate start = request.startDate() != null ? request.startDate() : today;
        LocalDate end = request.endDate();
        if (end != null && end.isBefore(start)) {
            throw new InvalidRequestException("endDate doit être postérieure ou égale à startDate");
        }
        boolean active = Boolean.TRUE.equals(request.active());
        if (active && !module.isActive()) {
            throw new InvalidRequestException("Le module " + moduleCode + " n'est plus commercialisé");
        }

        if (active && module.getParentCode() != null) {
            boolean parentEffective = tenantModuleRepository
                .findByTenantIdAndModuleCode(tenantId, module.getParentCode())
                .filter(p -> p.isEffectiveOn(today))
                .isPresent();
            if (!parentEffective) {
                throw new InvalidRequestException("Le module " + moduleCode
                    + " exige le module parent " + module.getParentCode() + " actif");
            }
        }

        TenantModule tm = tenantModuleRepository.findByTenantIdAndModuleCode(tenantId, moduleCode)
            .orElseGet(() -> TenantModule.builder().tenantId(tenantId).moduleCode(moduleCode).build());
        tm.setActive(active);
        tm.setStartDate(start);
        tm.setEndDate(end);
        tm.setOptions(request.options());
        TenantModule saved = tenantModuleRepository.save(tm);

        log.info("Module {} {} pour le tenant {} ({} → {})", moduleCode,
            active ? "activé" : "désactivé", tenantId, start, end);
        return mapper.toResponse(saved, module.getName(), module.isActive() && saved.isEffectiveOn(today));
    }

    /**
     * Calcule les codes effectifs : module en vente + droit actif et dans ses dates,
     * puis suppression des sous-modules dont le parent n'est pas effectif.
     */
    private Set<String> effectiveCodes(Collection<AppModule> catalog, Collection<TenantModule> entitlements) {
        LocalDate today = LocalDate.now(clock);
        Map<String, AppModule> byCode = catalog.stream()
            .collect(Collectors.toMap(AppModule::getCode, Function.identity()));
        Set<String> base = entitlements.stream()
            .filter(tm -> tm.isEffectiveOn(today))
            .map(TenantModule::getModuleCode)
            .filter(code -> byCode.containsKey(code) && byCode.get(code).isActive())
            .collect(Collectors.toSet());
        return base.stream()
            .filter(code -> byCode.get(code).getParentCode() == null
                || base.contains(byCode.get(code).getParentCode()))
            .collect(Collectors.toSet());
    }

    private void requireTenant(UUID tenantId) {
        if (!tenantRepository.existsById(tenantId)) {
            throw new ResourceNotFoundException("Tenant introuvable : " + tenantId);
        }
    }
}
