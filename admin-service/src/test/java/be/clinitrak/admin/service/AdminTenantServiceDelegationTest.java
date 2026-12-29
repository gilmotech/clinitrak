package be.clinitrak.admin.service;

import be.clinitrak.admin.client.AuthServiceClient;
import be.clinitrak.admin.client.AuthServiceClient.AuthTenant;
import be.clinitrak.admin.domain.entity.AdminTenant;
import be.clinitrak.admin.domain.repository.AdminTenantRepository;
import be.clinitrak.admin.domain.repository.SystemAuditLogRepository;
import be.clinitrak.admin.dto.TenantCreateRequest;
import be.clinitrak.admin.dto.TenantResponse;
import be.clinitrak.admin.exception.AdminException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DisplayName("AdminTenantService — délégation à auth-service")
class AdminTenantServiceDelegationTest {

    private final AdminTenantRepository tenants = mock(AdminTenantRepository.class);
    private final AuthServiceClient auth = mock(AuthServiceClient.class);
    private final AdminTenantService service = new AdminTenantService(
        tenants, mock(SystemAuditLogRepository.class), new ObjectMapper(), auth);

    @Test
    @DisplayName("création : auth-service crée le tenant et les modules, le lien est enregistré, CTC par défaut")
    void createDelegates() {
        UUID authId = UUID.randomUUID();
        when(tenants.existsBySlugAndDeletedFalse("erasme")).thenReturn(false);
        when(auth.createTenant(eq("erasme"), eq("Erasme"), any(), any()))
            .thenReturn(new AuthTenant(authId, "erasme", "Erasme", null, null, true, List.of("CTC")));
        when(tenants.save(any(AdminTenant.class))).thenAnswer(i -> {
            AdminTenant t = i.getArgument(0);
            t.setId(UUID.randomUUID());
            return t;
        });

        TenantResponse r = service.createTenant(new TenantCreateRequest("Erasme", "erasme", null, null, null));

        ArgumentCaptor<Set<String>> modules = ArgumentCaptor.forClass(Set.class);
        verify(auth).createTenant(eq("erasme"), eq("Erasme"), any(), modules.capture());
        assertThat(modules.getValue()).containsExactly("CTC");
        assertThat(r.authTenantId()).isEqualTo(authId);
        assertThat(r.activeModules()).containsExactly("CTC");
    }

    @Test
    @DisplayName("échec d'auth-service : rien n'est enregistré côté admin")
    void authFailureSavesNothing() {
        when(auth.createTenant(anyString(), anyString(), any(), any())).thenThrow(new AdminException("refusé"));
        assertThatThrownBy(() -> service.createTenant(new TenantCreateRequest("X", "xx-x", null, Set.of("ETHICS"), null)))
            .isInstanceOf(AdminException.class);
        verify(tenants, never()).save(any());
    }

    @Test
    @DisplayName("liste : les modules viennent d'auth-service ; auth injoignable = modules vides")
    void listReadsModulesFromAuth() {
        UUID authId = UUID.randomUUID();
        AdminTenant t = new AdminTenant();
        t.setId(UUID.randomUUID());
        t.setName("N");
        t.setSlug("n-n");
        t.setAuthTenantId(authId);
        when(tenants.findAllByDeletedFalse()).thenReturn(List.of(t));
        when(auth.listTenants()).thenReturn(List.of(
            new AuthTenant(authId, "n-n", "N", null, null, true, List.of("CTC", "ETHICS"))));
        assertThat(service.listTenants().get(0).activeModules()).containsExactly("CTC", "ETHICS");

        when(auth.listTenants()).thenThrow(new AdminException("injoignable"));
        assertThat(service.listTenants().get(0).activeModules()).isEmpty();
    }

    @Test
    @DisplayName("invitation : déléguée à auth-service avec le rôle ; statut selon l'envoi de l'email")
    void inviteDelegates() {
        UUID authId = UUID.randomUUID();
        AdminTenant t = new AdminTenant();
        t.setId(UUID.randomUUID());
        t.setSlug("hx-hx");
        t.setName("HX");
        t.setAuthTenantId(authId);
        when(tenants.findById(t.getId())).thenReturn(Optional.of(t));
        when(auth.invite(eq(authId), eq("a@h.be"), eq("A"), eq("B"), eq(Set.of("ROLE_PHARMACIST"))))
            .thenReturn(new AuthServiceClient.AuthInvitation(UUID.randomUUID(), "a@h.be", List.of("ROLE_PHARMACIST"), false));

        var r = service.inviteUser(t.getId(), new be.clinitrak.admin.dto.UserInviteRequest("a@h.be", "A", "B", "ROLE_PHARMACIST"));
        assertThat(r.status()).isEqualTo("INVITATION_CREATED_EMAIL_FAILED");
    }

    @Test
    @DisplayName("invitation : tenant sans lien auth-service refusé")
    void inviteWithoutLink() {
        AdminTenant t = new AdminTenant();
        t.setId(UUID.randomUUID());
        when(tenants.findById(t.getId())).thenReturn(Optional.of(t));
        assertThatThrownBy(() -> service.inviteUser(t.getId(), new be.clinitrak.admin.dto.UserInviteRequest("a@h.be", "A", "B", "ROLE_PHARMACIST")))
            .isInstanceOf(AdminException.class);
        verify(auth, never()).invite(any(), any(), any(), any(), any());
    }
}
