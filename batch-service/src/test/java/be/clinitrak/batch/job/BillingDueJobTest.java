package be.clinitrak.batch.job;

import be.clinitrak.batch.client.ServiceAuthClient;
import be.clinitrak.batch.feign.BillingClient;
import be.clinitrak.batch.feign.CtcClient;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.batch.core.step.StepContribution;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@DisplayName("Échéances de facturation — par tenant, avec jeton de service")
class BillingDueJobTest {

    CtcClient ctc = mock(CtcClient.class);
    BillingClient billing = mock(BillingClient.class);
    ServiceAuthClient auth = mock(ServiceAuthClient.class);
    BillingDueJob job = new BillingDueJob(ctc, billing, auth, null, null);

    @Test
    @DisplayName("seuls les tenants BILLING + CTC sont traités ; une panne n'arrête pas les autres mais fait échouer le job")
    void perTenant() throws Exception {
        UUID ok = UUID.randomUUID(), noBilling = UUID.randomUUID(), noCtc = UUID.randomUUID(), failing = UUID.randomUUID();
        UUID c1 = UUID.randomUUID(), c2 = UUID.randomUUID();
        when(auth.tenants()).thenReturn(List.of(
            new ServiceAuthClient.TenantInfo(failing, "ko", List.of("BILLING", "CTC")),
            new ServiceAuthClient.TenantInfo(noBilling, "a", List.of("CTC")),
            new ServiceAuthClient.TenantInfo(noCtc, "b", List.of("BILLING")),
            new ServiceAuthClient.TenantInfo(ok, "ok", List.of("BILLING", "CTC", "ETHICS"))));
        when(auth.bearer(failing)).thenThrow(new IllegalStateException("auth KO"));
        when(auth.bearer(ok)).thenReturn("Bearer tok");
        when(ctc.billableContracts("Bearer tok")).thenReturn(List.of(c1, c2));
        when(billing.generateDue("Bearer tok", c1)).thenReturn(List.of(Map.of("id", "x")));
        when(billing.generateDue("Bearer tok", c2)).thenReturn(List.of());

        assertThatThrownBy(() -> job.billingDueTasklet().execute(mock(StepContribution.class), null))
            .hasMessageContaining("1 tenant(s) ou contrat(s)");
        verify(auth, never()).bearer(noBilling);
        verify(auth, never()).bearer(noCtc);
        verify(billing).generateDue("Bearer tok", c1);
        verify(billing).generateDue("Bearer tok", c2);
    }

    @Test
    @DisplayName("un contrat en erreur n'empêche pas les suivants du même tenant")
    void contractFailure() {
        UUID t = UUID.randomUUID(), c1 = UUID.randomUUID(), c2 = UUID.randomUUID();
        when(auth.tenants()).thenReturn(List.of(new ServiceAuthClient.TenantInfo(t, "ok", List.of("BILLING", "CTC"))));
        when(auth.bearer(t)).thenReturn("Bearer tok");
        when(ctc.billableContracts("Bearer tok")).thenReturn(List.of(c1, c2));
        when(billing.generateDue("Bearer tok", c1)).thenThrow(new IllegalStateException("502"));
        when(billing.generateDue("Bearer tok", c2)).thenReturn(List.of(Map.of("id", "y")));
        assertThatThrownBy(() -> job.billingDueTasklet().execute(mock(StepContribution.class), null)).isInstanceOf(IllegalStateException.class);
        verify(billing).generateDue("Bearer tok", c2);
    }

    @Test
    @DisplayName("tout réussi : le job se termine sans erreur")
    void success() throws Exception {
        UUID t = UUID.randomUUID(), c = UUID.randomUUID();
        when(auth.tenants()).thenReturn(List.of(new ServiceAuthClient.TenantInfo(t, "ok", List.of("BILLING", "CTC"))));
        when(auth.bearer(t)).thenReturn("Bearer tok");
        when(ctc.billableContracts("Bearer tok")).thenReturn(List.of(c));
        when(billing.generateDue(any(), any())).thenReturn(List.of(Map.of("id", "z")));
        job.billingDueTasklet().execute(mock(StepContribution.class), null);
        verify(billing).generateDue("Bearer tok", c);
    }

    @Test
    @DisplayName("auth-service indisponible : le job échoue, rien n'est généré")
    void authDown() {
        when(auth.tenants()).thenThrow(new IllegalStateException("down"));
        assertThatThrownBy(() -> job.billingDueTasklet().execute(mock(StepContribution.class), null)).isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(billing);
    }
}
