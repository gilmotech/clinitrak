package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.AppModule;
import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.repository.AppModuleRepository;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.dto.TenantCreateRequest;
import be.clinitrak.auth.dto.TenantModuleRequest;
import be.clinitrak.auth.dto.TenantResponse;
import be.clinitrak.auth.exception.InvalidRequestException;
import be.clinitrak.auth.exception.ResourceNotFoundException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DisplayName("TenantManagementService")
class TenantManagementServiceTest {

    private final TenantRepository tenants = mock(TenantRepository.class);
    private final AppModuleRepository modules = mock(AppModuleRepository.class);
    private final ModuleEntitlementService entitlements = mock(ModuleEntitlementService.class);
    private final TenantManagementService service = new TenantManagementService(tenants, modules, entitlements,
        new be.clinitrak.auth.license.DeploymentProperties(null, null, null, 30, 60));
    private final UUID id = UUID.randomUUID();

    private void stubCatalog() {
        when(modules.findAll()).thenReturn(List.of(
            AppModule.builder().code("CTC").name("CTC").build(),
            AppModule.builder().code("CTC_QUALITY").name("Q").parentCode("CTC").build(),
            AppModule.builder().code("ETHICS").name("E").build()));
        when(tenants.save(any(Tenant.class))).thenAnswer(i -> {
            Tenant t = i.getArgument(0);
            t.setId(id);
            return t;
        });
    }

    @Test
    @DisplayName("création : modules activés parents avant enfants")
    void createOrdersParentsFirst() {
        stubCatalog();
        when(entitlements.getActiveModuleCodes(id)).thenReturn(List.of("CTC", "CTC_QUALITY", "ETHICS"));

        TenantResponse r = service.create(new TenantCreateRequest("saintluc2", "SL2", null, null,
            Set.of("CTC_QUALITY", "ETHICS", "CTC")));

        InOrder order = inOrder(entitlements);
        order.verify(entitlements).setEntitlement(eq(id), eq("CTC"), any(TenantModuleRequest.class));
        order.verify(entitlements).setEntitlement(eq(id), eq("CTC_QUALITY"), any(TenantModuleRequest.class));
        assertThat(r.id()).isEqualTo(id);
        assertThat(r.activeModules()).containsExactly("CTC", "CTC_QUALITY", "ETHICS");
    }

    @Test
    @DisplayName("slug déjà pris : refusé ; module inconnu : 404")
    void errors() {
        when(tenants.existsBySlug("pris")).thenReturn(true);
        assertThatThrownBy(() -> service.create(new TenantCreateRequest("pris", "X", null, null, null)))
            .isInstanceOf(InvalidRequestException.class);
        verify(tenants, never()).save(any());

        stubCatalog();
        assertThatThrownBy(() -> service.create(new TenantCreateRequest("nouveau", "X", null, null, Set.of("NOPE"))))
            .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("installation locale : création de tenant refusée (409)")
    void createRefusedOnPremise() {
        TenantManagementService onPrem = new TenantManagementService(tenants, modules, entitlements,
            new be.clinitrak.auth.license.DeploymentProperties(
                be.clinitrak.auth.license.DeploymentMode.ON_PREMISE, null, null, 30, 60));
        assertThatThrownBy(() -> onPrem.create(new TenantCreateRequest("nouveau", "X", null, null, null)))
            .isInstanceOf(be.clinitrak.auth.exception.ConflictException.class);
        verify(tenants, never()).save(any());
    }
}
