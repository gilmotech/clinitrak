package be.clinitrak.admin.service;

import be.clinitrak.admin.client.AuthServiceClient;
import be.clinitrak.admin.config.HealthProperties;
import be.clinitrak.admin.domain.entity.AdminTenant;
import be.clinitrak.admin.domain.repository.AdminTenantRepository;
import be.clinitrak.admin.domain.repository.SystemAuditLogRepository;
import be.clinitrak.admin.dto.TenantConfigUpdateRequest;
import be.clinitrak.admin.exception.AdminException;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@DisplayName("Admin — configuration, statistiques, santé et export")
class AdminRulesTest {

    AdminTenantRepository tenants = mock(AdminTenantRepository.class);
    AuthServiceClient auth = mock(AuthServiceClient.class);
    AdminTenantService service = new AdminTenantService(tenants, mock(SystemAuditLogRepository.class), new ObjectMapper(), auth);

    private AdminTenant tenant(String config) {
        AdminTenant t = new AdminTenant();
        t.setId(UUID.randomUUID());
        t.setName("Hôpital");
        t.setSlug("hop");
        t.setConfiguration(config);
        return t;
    }

    @Test
    @DisplayName("Mise à jour partielle : un champ absent garde sa valeur, il ne revient pas au défaut")
    void partialUpdateKeepsOtherFields() {
        AdminTenant t = tenant("{\"ceNumberFormat\":\"AAAA-NNN\",\"timezone\":\"Europe/Paris\",\"defaultLanguage\":\"nl\","
            + "\"maxUsers\":200,\"storageQuotaGb\":500,\"enabledFeatures\":{\"x\":true}}");
        when(tenants.findById(t.getId())).thenReturn(Optional.of(t));
        when(tenants.save(any())).thenAnswer(i -> i.getArgument(0));
        when(auth.listTenants()).thenReturn(List.of());

        service.updateConfiguration(t.getId(), new TenantConfigUpdateRequest(null, null, null, 300, null));

        assertThat(t.getConfiguration()).contains("AAAA-NNN", "Europe/Paris", "\"nl\"", "300", "500", "\"x\"");
    }

    @Test
    @DisplayName("Valeurs de configuration invalides refusées")
    void validation() {
        AdminTenant t = tenant(null);
        when(tenants.findById(t.getId())).thenReturn(Optional.of(t));
        for (TenantConfigUpdateRequest bad : List.of(
            new TenantConfigUpdateRequest(null, "Mars/Phobos", null, null, null),
            new TenantConfigUpdateRequest(null, null, "francais", null, null),
            new TenantConfigUpdateRequest(null, null, null, 0, null),
            new TenantConfigUpdateRequest(null, null, null, null, -5))) {
            assertThatThrownBy(() -> service.updateConfiguration(t.getId(), bad)).isInstanceOf(AdminException.class);
        }
        verify(tenants, never()).save(any());
    }

    @Test
    @DisplayName("Statistiques : aucun chiffre inventé")
    void statisticsAreNotFabricated() {
        AdminTenant t = tenant(null);
        when(tenants.findById(t.getId())).thenReturn(Optional.of(t));
        var stats = service.getTenantStatistics(t.getId());
        assertThat(stats.userCount()).isNull();
        assertThat(stats.studyCount()).isNull();
        assertThat(stats.activeStudies()).isNull();
    }

    @Test
    @DisplayName("Santé : un service injoignable est DOWN et dégrade le statut global ; plus de UP déduit de la base")
    void healthIsReal() {
        EntityManager em = mock(EntityManager.class);
        Query q = mock(Query.class);
        when(em.createNativeQuery(anyString())).thenReturn(q);
        when(q.getSingleResult()).thenReturn(1);
        HealthProperties props = new HealthProperties();
        props.setServices(Map.of("auth-service", "http://127.0.0.1:1"));   // port fermé

        var health = new SystemAuditLogService(mock(SystemAuditLogRepository.class), em, props).getSystemHealth();

        assertThat(health.services()).containsEntry("database", "UP").containsEntry("auth-service", "DOWN");
        assertThat(health.status()).isEqualTo("DEGRADED");
    }

    @Test
    @DisplayName("Export : les cellules ressemblant à une formule sont neutralisées")
    void excelInjection() {
        assertThat(SystemAuditLogService.safeCell("=HYPERLINK(\"http://x\")")).startsWith("'=");
        assertThat(SystemAuditLogService.safeCell("+1")).startsWith("'");
        assertThat(SystemAuditLogService.safeCell("@SUM(A1)")).startsWith("'");
        assertThat(SystemAuditLogService.safeCell("INVITE_USER")).isEqualTo("INVITE_USER");
        assertThat(SystemAuditLogService.safeCell(null)).isEmpty();
    }
}
