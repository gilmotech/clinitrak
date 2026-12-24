package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.AppModule;
import be.clinitrak.auth.domain.entity.TenantModule;
import be.clinitrak.auth.domain.repository.AppModuleRepository;
import be.clinitrak.auth.domain.repository.TenantModuleRepository;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.dto.TenantModuleRequest;
import be.clinitrak.auth.dto.TenantModuleResponse;
import be.clinitrak.auth.exception.InvalidRequestException;
import be.clinitrak.auth.exception.ResourceNotFoundException;
import be.clinitrak.auth.license.DeploymentProperties;
import be.clinitrak.auth.mapper.ModuleMapperImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("ModuleEntitlementService")
class ModuleEntitlementServiceTest {

    private static final UUID TENANT = UUID.randomUUID();
    private static final LocalDate TODAY = LocalDate.of(2026, 6, 15);

    @Mock AppModuleRepository moduleRepository;
    @Mock TenantModuleRepository tenantModuleRepository;
    @Mock TenantRepository tenantRepository;

    ModuleEntitlementService service;

    @BeforeEach
    void setUp() {
        ZoneId zone = ZoneId.of("Europe/Brussels");
        Clock clock = Clock.fixed(TODAY.atTime(12, 0).atZone(zone).toInstant(), zone);
        service = new ModuleEntitlementService(moduleRepository, tenantModuleRepository,
            tenantModuleRepository::findByTenantId, new DeploymentProperties(null, null, null, 30, 60),
            tenantRepository, new ModuleMapperImpl(), clock);
        when(tenantRepository.existsById(TENANT)).thenReturn(true);
        when(moduleRepository.findAll()).thenReturn(catalog());
        when(moduleRepository.findAllByOrderByDisplayOrderAscCodeAsc()).thenReturn(catalog());
        for (AppModule m : catalog()) {
            when(moduleRepository.findByCode(m.getCode())).thenReturn(Optional.of(m));
        }
        when(tenantModuleRepository.save(any(TenantModule.class))).thenAnswer(i -> i.getArgument(0));
    }

    private static List<AppModule> catalog() {
        return List.of(
            AppModule.builder().code("ETHICS").name("Éthique").build(),
            AppModule.builder().code("CTC").name("CTC").build(),
            AppModule.builder().code("CTC_QUALITY").name("CTC Qualité").parentCode("CTC").build(),
            AppModule.builder().code("BILLING").name("Facturation").active(false).build());
    }

    private static TenantModule tm(String code, boolean active, LocalDate start, LocalDate end) {
        return TenantModule.builder().tenantId(TENANT).moduleCode(code)
            .active(active).startDate(start).endDate(end).build();
    }

    @Test
    @DisplayName("codes actifs : respecte active, dates (fin incluse), module retiré de la vente ; triés")
    void activeCodes_respectsRules() {
        when(tenantModuleRepository.findByTenantId(TENANT)).thenReturn(List.of(
            tm("ETHICS", true, TODAY.minusDays(10), TODAY),                // fin incluse → actif
            tm("CTC", true, TODAY, null),                                  // début aujourd'hui → actif
            tm("BILLING", true, TODAY.minusDays(1), null),                 // module retiré de la vente
            tm("STUDY", true, TODAY.plusDays(1), null),                    // pas commencé (et absent du catalogue)
            tm("PHARMACY", false, TODAY.minusDays(5), null)));             // désactivé

        assertThat(service.getActiveModuleCodes(TENANT)).containsExactly("CTC", "ETHICS");
    }

    @Test
    @DisplayName("codes actifs : droit expiré hier exclu, liste vide sans droit")
    void activeCodes_expiredAndEmpty() {
        when(tenantModuleRepository.findByTenantId(TENANT)).thenReturn(
            List.of(tm("ETHICS", true, TODAY.minusDays(10), TODAY.minusDays(1))));
        assertThat(service.getActiveModuleCodes(TENANT)).isEmpty();

        when(tenantModuleRepository.findByTenantId(TENANT)).thenReturn(List.of());
        assertThat(service.getActiveModuleCodes(TENANT)).isEmpty();
    }

    @Test
    @DisplayName("liste tenant : une ligne par module du catalogue, non souscrit = inactif")
    void tenantModules_oneRowPerCatalogEntry() {
        when(tenantModuleRepository.findByTenantId(TENANT)).thenReturn(
            List.of(tm("ETHICS", true, TODAY, null)));

        List<TenantModuleResponse> rows = service.getTenantModules(TENANT);

        assertThat(rows).extracting(TenantModuleResponse::moduleCode).containsExactly("ETHICS", "CTC", "CTC_QUALITY", "BILLING");
        assertThat(rows).extracting(TenantModuleResponse::effective).containsExactly(true, false, false, false);
        assertThat(rows.get(1).startDate()).isNull();
        assertThat(service.getEffectiveModules(TENANT)).hasSize(1);
    }

    @Test
    @DisplayName("activation : crée le droit, début = aujourd'hui par défaut, options conservées")
    void activate_createsEntitlement() {
        when(tenantModuleRepository.findByTenantIdAndModuleCode(TENANT, "CTC")).thenReturn(Optional.empty());

        TenantModuleResponse res = service.setEntitlement(TENANT, "CTC",
            new TenantModuleRequest(true, null, null, Map.of("quota", 5)));

        ArgumentCaptor<TenantModule> cap = ArgumentCaptor.forClass(TenantModule.class);
        verify(tenantModuleRepository).save(cap.capture());
        assertThat(cap.getValue().getStartDate()).isEqualTo(TODAY);
        assertThat(cap.getValue().getEndDate()).isNull();
        assertThat(cap.getValue().getOptions()).containsEntry("quota", 5);
        assertThat(res.effective()).isTrue();
    }

    @Test
    @DisplayName("désactivation : met à jour le droit existant, plus effectif")
    void deactivate_updatesExisting() {
        TenantModule existing = tm("ETHICS", true, TODAY.minusDays(30), null);
        when(tenantModuleRepository.findByTenantIdAndModuleCode(TENANT, "ETHICS")).thenReturn(Optional.of(existing));

        TenantModuleResponse res = service.setEntitlement(TENANT, "ETHICS",
            new TenantModuleRequest(false, TODAY.minusDays(30), null, null));

        assertThat(existing.isActive()).isFalse();
        assertThat(res.active()).isFalse();
        assertThat(res.effective()).isFalse();
    }

    @Test
    @DisplayName("activation avec début futur : enregistrée mais pas encore effective")
    void activate_futureStart_notEffective() {
        when(tenantModuleRepository.findByTenantIdAndModuleCode(TENANT, "CTC")).thenReturn(Optional.empty());
        TenantModuleResponse res = service.setEntitlement(TENANT, "CTC",
            new TenantModuleRequest(true, TODAY.plusDays(7), null, null));
        assertThat(res.active()).isTrue();
        assertThat(res.effective()).isFalse();
    }

    @Test
    @DisplayName("erreurs : tenant inconnu, module inconnu, dates incohérentes, module retiré de la vente")
    void errors() {
        UUID unknown = UUID.randomUUID();
        assertThatThrownBy(() -> service.setEntitlement(unknown, "CTC", new TenantModuleRequest(true, null, null, null)))
            .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.setEntitlement(TENANT, "NOPE", new TenantModuleRequest(true, null, null, null)))
            .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.setEntitlement(TENANT, "CTC",
            new TenantModuleRequest(true, TODAY, TODAY.minusDays(1), null)))
            .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> service.setEntitlement(TENANT, "BILLING", new TenantModuleRequest(true, null, null, null)))
            .isInstanceOf(InvalidRequestException.class);
        verify(tenantModuleRepository, never()).save(any());
    }

    @Test
    @DisplayName("module retiré de la vente : désactivation autorisée")
    void deactivateRetiredModule_allowed() {
        when(tenantModuleRepository.findByTenantIdAndModuleCode(TENANT, "BILLING")).thenReturn(Optional.empty());
        assertThat(service.setEntitlement(TENANT, "BILLING", new TenantModuleRequest(false, null, null, null)).active())
            .isFalse();
    }

    @Test
    @DisplayName("sous-module : effectif seulement si le parent l'est (règle dérivée)")
    void child_requiresEffectiveParent() {
        when(tenantModuleRepository.findByTenantId(TENANT)).thenReturn(List.of(
            tm("CTC_QUALITY", true, TODAY, null)));
        assertThat(service.getActiveModuleCodes(TENANT)).isEmpty();

        when(tenantModuleRepository.findByTenantId(TENANT)).thenReturn(List.of(
            tm("CTC_QUALITY", true, TODAY, null), tm("CTC", true, TODAY, null)));
        assertThat(service.getActiveModuleCodes(TENANT)).containsExactly("CTC", "CTC_QUALITY");

        // parent désactivé : l'enfant reste stocké mais n'est plus effectif
        when(tenantModuleRepository.findByTenantId(TENANT)).thenReturn(List.of(
            tm("CTC_QUALITY", true, TODAY, null), tm("CTC", false, TODAY, null)));
        assertThat(service.getTenantModules(TENANT))
            .filteredOn(r -> r.moduleCode().equals("CTC_QUALITY"))
            .singleElement().satisfies(r -> {
                assertThat(r.active()).isTrue();
                assertThat(r.effective()).isFalse();
            });
    }

    @Test
    @DisplayName("activation d'un sous-module : refusée sans parent effectif, acceptée avec")
    void activateChild_requiresParent() {
        when(tenantModuleRepository.findByTenantIdAndModuleCode(TENANT, "CTC_QUALITY")).thenReturn(Optional.empty());
        when(tenantModuleRepository.findByTenantIdAndModuleCode(TENANT, "CTC")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.setEntitlement(TENANT, "CTC_QUALITY",
            new TenantModuleRequest(true, null, null, null)))
            .isInstanceOf(InvalidRequestException.class).hasMessageContaining("CTC");
        verify(tenantModuleRepository, never()).save(any());

        when(tenantModuleRepository.findByTenantIdAndModuleCode(TENANT, "CTC"))
            .thenReturn(Optional.of(tm("CTC", true, TODAY.minusDays(1), null)));
        assertThat(service.setEntitlement(TENANT, "CTC_QUALITY",
            new TenantModuleRequest(true, null, null, null)).active()).isTrue();

        // la désactivation d'un sous-module n'exige pas le parent
        when(tenantModuleRepository.findByTenantIdAndModuleCode(TENANT, "CTC"))
            .thenReturn(Optional.empty());
        assertThat(service.setEntitlement(TENANT, "CTC_QUALITY",
            new TenantModuleRequest(false, null, null, null)).active()).isFalse();
    }

    @Test
    @DisplayName("installation locale : modification de module refusée (409), droits issus de la source")
    void onPremiseRefusesWrites() {
        ModuleEntitlementService onPrem = new ModuleEntitlementService(moduleRepository, tenantModuleRepository,
            id -> List.of(tm("ETHICS", true, TODAY, null)),
            new DeploymentProperties(be.clinitrak.auth.license.DeploymentMode.ON_PREMISE, null, null, 30, 60),
            tenantRepository, new ModuleMapperImpl(), Clock.fixed(Instant.parse("2026-06-15T10:00:00Z"), ZoneId.of("Europe/Brussels")));
        assertThatThrownBy(() -> onPrem.setEntitlement(TENANT, "CTC", new TenantModuleRequest(true, null, null, null)))
            .isInstanceOf(be.clinitrak.auth.exception.ConflictException.class);
        verify(tenantModuleRepository, never()).save(any());
        assertThat(onPrem.getActiveModuleCodes(TENANT)).containsExactly("ETHICS");
    }
}
