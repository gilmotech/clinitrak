package be.clinitrak.batch;

import be.clinitrak.batch.client.ServiceAuthClient;
import be.clinitrak.batch.feign.BillingClient;
import be.clinitrak.batch.job.ExportScheduleJob;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.batch.core.step.tasklet.Tasklet;
import org.springframework.batch.infrastructure.repeat.RepeatStatus;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@DisplayName("Batch — envois d'export planifiés")
class ExportScheduleJobTest {

    BillingClient billing = mock(BillingClient.class);
    ServiceAuthClient auth = mock(ServiceAuthClient.class);
    be.clinitrak.batch.feign.NotificationClient notif = mock(be.clinitrak.batch.feign.NotificationClient.class);
    UUID withBilling = UUID.randomUUID(), withoutBilling = UUID.randomUUID(), broken = UUID.randomUUID();

    private Tasklet tasklet() {
        when(auth.tenants()).thenReturn(List.of(
            new ServiceAuthClient.TenantInfo(withBilling, "a", List.of("BILLING", "CTC")),
            new ServiceAuthClient.TenantInfo(withoutBilling, "b", List.of("CTC")),
            new ServiceAuthClient.TenantInfo(broken, "c", List.of("BILLING"))));
        when(auth.bearer(any())).thenAnswer(i -> "Bearer " + i.getArgument(0));
        return new ExportScheduleJob(billing, notif, auth, null, null).exportScheduleTasklet();
    }

    @Test
    @DisplayName("Seuls les tenants avec BILLING sont traités ; un envoi en échec fait échouer le job sans arrêter les autres")
    void onlyBillingTenantsAndFailuresSurface() throws Exception {
        Tasklet t = tasklet();
        when(billing.runDueExports("Bearer " + withBilling)).thenReturn(List.of(Map.of("scheduleId", "s1", "status", "SENT")));
        when(billing.runDueExports("Bearer " + broken)).thenThrow(new IllegalStateException("billing injoignable"));

        assertThatThrownBy(() -> t.execute(mock(org.springframework.batch.core.step.StepContribution.class), null)).isInstanceOf(IllegalStateException.class).hasMessageContaining("1 envoi");
        verify(billing).runDueExports("Bearer " + withBilling);
        verify(billing, never()).runDueExports("Bearer " + withoutBilling);
    }

    @Test
    @DisplayName("Tout réussi ou rien de dû : le job se termine normalement")
    void success() throws Exception {
        Tasklet t = tasklet();
        when(billing.runDueExports(any())).thenReturn(List.of());
        assertThat(t.execute(mock(org.springframework.batch.core.step.StepContribution.class), null)).isEqualTo(RepeatStatus.FINISHED);
    }

    @Test
    @DisplayName("Échec d'un envoi : e-mail au rôle configuré (motif court, sans secret) ; sans rôle configuré, aucun e-mail")
    void alertOnFailure() throws Exception {
        Tasklet t = tasklet();
        UUID user = UUID.randomUUID();
        when(billing.runDueExports("Bearer " + withBilling)).thenReturn(List.of(Map.of("scheduleId", "s1", "profileName", "SAP",
            "destinationName", "ERP", "status", "FAILED", "error", "Le serveur distant a répondu 401")));
        when(billing.runDueExports("Bearer " + broken)).thenReturn(List.of());
        when(billing.settings(any())).thenReturn(Map.of("draftNotificationRole", "ROLE_CTC_COFI"));
        when(auth.recipients(withBilling, "ROLE_CTC_COFI")).thenReturn(List.of(new ServiceAuthClient.Recipient(user, "compta@example.org")));

        assertThatThrownBy(() -> t.execute(mock(org.springframework.batch.core.step.StepContribution.class), null)).isInstanceOf(IllegalStateException.class);

        var captor = org.mockito.ArgumentCaptor.forClass(Map.class);
        verify(notif).sendNotification(eq("Bearer " + withBilling), captor.capture());
        assertThat(captor.getValue().get("type")).isEqualTo("BILLING_EXPORT_FAILED");
        assertThat(captor.getValue().get("templateName")).isEqualTo("billing-export-failed");
        assertThat(captor.getValue().get("targetUrl")).isEqualTo("/billing");
        assertThat(String.valueOf(captor.getValue().get("templateVars"))).contains("SAP → ERP : Le serveur distant a répondu 401");
    }

    @Test
    @DisplayName("Échec sans rôle comptable configuré : aucun e-mail, le job échoue quand même")
    void noAlertWithoutRole() throws Exception {
        Tasklet t = tasklet();
        when(billing.runDueExports("Bearer " + withBilling)).thenReturn(List.of(Map.of("scheduleId", "s1", "status", "FAILED", "error", "x")));
        when(billing.runDueExports("Bearer " + broken)).thenReturn(List.of());
        when(billing.settings(any())).thenReturn(Map.of());
        assertThatThrownBy(() -> t.execute(mock(org.springframework.batch.core.step.StepContribution.class), null)).isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(notif);
    }
}
