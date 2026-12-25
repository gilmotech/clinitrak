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
import static org.mockito.Mockito.*;

@DisplayName("Batch — envois d'export planifiés")
class ExportScheduleJobTest {

    BillingClient billing = mock(BillingClient.class);
    ServiceAuthClient auth = mock(ServiceAuthClient.class);
    UUID withBilling = UUID.randomUUID(), withoutBilling = UUID.randomUUID(), broken = UUID.randomUUID();

    private Tasklet tasklet() {
        when(auth.tenants()).thenReturn(List.of(
            new ServiceAuthClient.TenantInfo(withBilling, "a", List.of("BILLING", "CTC")),
            new ServiceAuthClient.TenantInfo(withoutBilling, "b", List.of("CTC")),
            new ServiceAuthClient.TenantInfo(broken, "c", List.of("BILLING"))));
        when(auth.bearer(any())).thenAnswer(i -> "Bearer " + i.getArgument(0));
        return new ExportScheduleJob(billing, auth, null, null).exportScheduleTasklet();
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
}
