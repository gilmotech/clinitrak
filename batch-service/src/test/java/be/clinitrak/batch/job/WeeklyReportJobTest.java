package be.clinitrak.batch.job;

import be.clinitrak.batch.client.ServiceAuthClient;
import be.clinitrak.batch.feign.NotificationClient;
import be.clinitrak.batch.feign.PharmacyClient;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.batch.core.step.StepContribution;
import org.springframework.batch.infrastructure.repeat.RepeatStatus;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("Rapport hebdomadaire — par tenant, avec jeton de service")
class WeeklyReportJobTest {

    PharmacyClient pharmacy = mock(PharmacyClient.class);
    NotificationClient notification = mock(NotificationClient.class);
    ServiceAuthClient auth = mock(ServiceAuthClient.class);

    @Test
    @DisplayName("seuls les tenants avec PHARMACY sont traités ; un tenant en erreur n'arrête pas les autres")
    void perTenant() throws Exception {
        UUID withPharmacy = UUID.randomUUID(), noPharmacy = UUID.randomUUID(), failing = UUID.randomUUID();
        UUID pharmacist = UUID.randomUUID();
        when(auth.tenants()).thenReturn(List.of(
            new ServiceAuthClient.TenantInfo(failing, "ko", List.of("PHARMACY")),
            new ServiceAuthClient.TenantInfo(noPharmacy, "ethique", List.of("ETHICS")),
            new ServiceAuthClient.TenantInfo(withPharmacy, "ok", List.of("CTC", "PHARMACY"))));
        when(auth.bearer(failing)).thenThrow(new IllegalStateException("auth KO"));
        when(auth.bearer(withPharmacy)).thenReturn("Bearer tok");
        when(pharmacy.getAlerts("Bearer tok")).thenReturn(Map.of("alerts", List.of(Map.of("x", 1), Map.of("x", 2)), "criticalCount", 1));
        when(auth.recipients(withPharmacy, "ROLE_PHARMACIST"))
            .thenReturn(List.of(new ServiceAuthClient.Recipient(pharmacist, "ph@hopital.test")));

        // le job n'utilise ni JobRepository ni transaction pour son tasklet
        var job = new WeeklyReportJob(pharmacy, auth, notification, null, null);
        // un tenant en erreur ne bloque pas les autres, mais le job échoue à la fin pour que ce soit visible
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> job.weeklyReportTasklet().execute(mock(StepContribution.class), null))
            .hasMessageContaining("1 tenant(s)");
        verify(auth, never()).bearer(noPharmacy);
        verify(notification, times(1)).sendNotification(eq("Bearer tok"), any());
    }

    @Test
    @DisplayName("auth-service indisponible : le job échoue (pas de faux succès) et n'envoie rien")
    void authDown() throws Exception {
        when(auth.tenants()).thenThrow(new IllegalStateException("down"));
        var job = new WeeklyReportJob(pharmacy, auth, notification, null, null);
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> job.weeklyReportTasklet().execute(mock(StepContribution.class), null))
            .isInstanceOf(IllegalStateException.class);
        verify(notification, never()).sendNotification(any(), any());
    }
}
