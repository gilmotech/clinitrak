package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.AppModule;
import be.clinitrak.auth.domain.entity.TenantModule;
import be.clinitrak.auth.domain.repository.AppModuleRepository;
import be.clinitrak.auth.domain.repository.TenantModuleRepository;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.dto.ModuleResponse;
import be.clinitrak.auth.dto.TenantModuleRequest;
import be.clinitrak.auth.dto.TenantModuleResponse;
import be.clinitrak.auth.exception.InvalidRequestException;
import be.clinitrak.auth.exception.ResourceNotFoundException;
import be.clinitrak.auth.mapper.ModuleMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Gestion des droits des tenants sur les modules vendables.
 *
 * <p>Règle : un module est <em>effectif</em> pour un tenant si le module est en vente
 * ({@code modules.active}), le droit est actif et {@code startDate <= aujourd'hui <= endDate}
 * (fin incluse, nulle = sans échéance). « Aujourd'hui » vient de l'horloge applicative.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ModuleEntitlementService {

    private final AppModuleRepository moduleRepository;
    private final TenantModuleRepository tenantModuleRepository;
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
        LocalDate today = LocalDate.now(clock);
        Map<String, TenantModule> byCode = tenantModuleRepository.findByTenantId(tenantId).stream()
            .collect(Collectors.toMap(TenantModule::getModuleCode, Function.identity()));

        return moduleRepository.findAllByOrderByDisplayOrderAscCodeAsc().stream()
            .map(module -> {
                TenantModule tm = byCode.get(module.getCode());
                if (tm == null) {
                    return new TenantModuleResponse(module.getCode(), module.getName(),
                        false, false, null, null, null);
                }
                return mapper.toResponse(tm, module.getName(), module.isActive() && tm.isEffectiveOn(today));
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
        LocalDate today = LocalDate.now(clock);
        Map<String, AppModule> catalog = moduleRepository.findAll().stream()
            .collect(Collectors.toMap(AppModule::getCode, Function.identity()));
        return tenantModuleRepository.findByTenantId(tenantId).stream()
            .filter(tm -> tm.isEffectiveOn(today))
            .map(TenantModule::getModuleCode)
            .filter(code -> catalog.containsKey(code) && catalog.get(code).isActive())
            .sorted()
            .toList();
    }

    /**
     * Active ou désactive un module pour un tenant (remplacement complet du droit).
     *
     * <p>{@code startDate} absent = aujourd'hui ; {@code endDate} absent = sans échéance ;
     * {@code options} absent = aucune. Une activation est refusée si le module n'est plus en vente.
     *
     * @param tenantId   identifiant du tenant
     * @param moduleCode code du module
     * @param request    nouvel état du droit
     * @return le droit enregistré
     * @throws ResourceNotFoundException si tenant ou module inconnu
     * @throws InvalidRequestException   si dates incohérentes ou module retiré de la vente
     */
    @Transactional
    public TenantModuleResponse setEntitlement(UUID tenantId, String moduleCode, TenantModuleRequest request) {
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

    private void requireTenant(UUID tenantId) {
        if (!tenantRepository.existsById(tenantId)) {
            throw new ResourceNotFoundException("Tenant introuvable : " + tenantId);
        }
    }
}
