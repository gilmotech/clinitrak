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
    be.clinitrak.batch.feign.NotificationClient notif = mock(be.clinitrak.batch.feign.NotificationClient.class);
    BillingDueJob job = new BillingDueJob(ctc, billing, notif, auth, null, null);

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

    // ── e-mail des brouillons créés ─────────────────────────────────────────

    private final UUID tenantId = UUID.randomUUID();
    private final ServiceAuthClient.TenantInfo tenant = new ServiceAuthClient.TenantInfo(tenantId, "t", List.of("BILLING", "CTC"));
    private final List<Map<String, Object>> drafts = List.of(Map.of("customerName", "Promoteur SA", "totalInclVat", "1210.00", "currency", "EUR"));

    @Test
    @DisplayName("rôle configuré : un e-mail par utilisateur du rôle, avec le détail des brouillons")
    void mailsConfiguredRole() {
        when(billing.settings("Bearer tok")).thenReturn(Map.of("draftNotificationRole", "ROLE_CTC_COFI"));
        UUID u1 = UUID.randomUUID(), u2 = UUID.randomUUID();
        when(auth.recipients(tenantId, "ROLE_CTC_COFI")).thenReturn(List.of(
            new ServiceAuthClient.Recipient(u1, "a@h.be"), new ServiceAuthClient.Recipient(u2, "b@h.be")));
        org.assertj.core.api.Assertions.assertThat(job.notifyDrafts(tenant, "Bearer tok", drafts)).isTrue();
        var captor = org.mockito.ArgumentCaptor.forClass(Map.class);
        verify(notif, times(2)).sendNotification(eq("Bearer tok"), captor.capture());
        Map<?, ?> sent = captor.getAllValues().get(0);
        org.assertj.core.api.Assertions.assertThat(sent.get("type")).isEqualTo("BILLING_DRAFTS_CREATED");
        org.assertj.core.api.Assertions.assertThat(sent.get("templateName")).isEqualTo("billing-drafts-created");
        org.assertj.core.api.Assertions.assertThat(sent.get("targetUrl")).isEqualTo("/billing");
        org.assertj.core.api.Assertions.assertThat(((Map<?, ?>) sent.get("templateVars")).get("lines").toString()).contains("Promoteur SA — 1210.00 EUR TTC");
    }

    @Test
    @DisplayName("aucun rôle configuré (défaut) ou paramètres absents : aucun e-mail, pas une erreur")
    void noMailByDefault() {
        when(billing.settings("Bearer tok")).thenReturn(null);
        org.assertj.core.api.Assertions.assertThat(job.notifyDrafts(tenant, "Bearer tok", drafts)).isTrue();
        when(billing.settings("Bearer tok")).thenReturn(Map.of("sellerName", "H"));
        org.assertj.core.api.Assertions.assertThat(job.notifyDrafts(tenant, "Bearer tok", drafts)).isTrue();
        verifyNoInteractions(notif);
    }

    @Test
    @DisplayName("rôle configuré sans utilisateur, ou envoi impossible à tous : signalé (faux), sans exception")
    void failuresReported() {
        when(billing.settings("Bearer tok")).thenReturn(Map.of("draftNotificationRole", "ROLE_CTC_COFI"));
        when(auth.recipients(tenantId, "ROLE_CTC_COFI")).thenReturn(List.of());
        org.assertj.core.api.Assertions.assertThat(job.notifyDrafts(tenant, "Bearer tok", drafts)).isFalse();
        when(auth.recipients(tenantId, "ROLE_CTC_COFI")).thenReturn(List.of(new ServiceAuthClient.Recipient(UUID.randomUUID(), "a@h.be")));
        doThrow(new IllegalStateException("smtp")).when(notif).sendNotification(any(), any());
        org.assertj.core.api.Assertions.assertThat(job.notifyDrafts(tenant, "Bearer tok", drafts)).isFalse();
    }

    @Test
    @DisplayName("l'e-mail est limité à 20 lignes avec un résumé du reste")
    void capsLines() {
        when(billing.settings("Bearer tok")).thenReturn(Map.of("draftNotificationRole", "ROLE_CTC_COFI"));
        when(auth.recipients(tenantId, "ROLE_CTC_COFI")).thenReturn(List.of(new ServiceAuthClient.Recipient(UUID.randomUUID(), "a@h.be")));
        List<Map<String, Object>> many = java.util.Collections.nCopies(25, drafts.get(0));
        job.notifyDrafts(tenant, "Bearer tok", many);
        var captor = org.mockito.ArgumentCaptor.forClass(Map.class);
        verify(notif).sendNotification(eq("Bearer tok"), captor.capture());
        Map<?, ?> vars = (Map<?, ?>) captor.getValue().get("templateVars");
        org.assertj.core.api.Assertions.assertThat((List<?>) vars.get("lines")).hasSize(20);
        org.assertj.core.api.Assertions.assertThat(vars.get("more")).isEqualTo("… et 5 autre(s).");
    }
}
