package be.clinitrak.batch.job;

import be.clinitrak.batch.client.ServiceAuthClient;
import be.clinitrak.batch.feign.EthicsClient;
import be.clinitrak.batch.feign.NotificationClient;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.batch.core.step.StepContribution;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@DisplayName("Rappels de rapports annuels — par tenant, avec accusé d'envoi")
class NightlyReminderJobTest {

    EthicsClient ethics = mock(EthicsClient.class);
    NotificationClient notification = mock(NotificationClient.class);
    ServiceAuthClient auth = mock(ServiceAuthClient.class);
    UUID tenant = UUID.randomUUID();
    UUID report = UUID.randomUUID();
    UUID secretary = UUID.randomUUID();

    private Map<String, Object> reminder() {
        return Map.of("reportId", report.toString(), "threshold", "J-30", "daysUntilDue", 28,
            "dueDate", "2027-01-31", "studyTitle", "Étude X", "studyNumber", "CE-1");
    }

    private NightlyReminderJob job() {
        return new NightlyReminderJob(ethics, auth, notification, null, null);
    }

    @Test
    @DisplayName("Seuls les tenants ETHICS sont traités ; le rappel est notifié puis marqué envoyé")
    void sendsThenAcks() throws Exception {
        UUID other = UUID.randomUUID();
        when(auth.tenants()).thenReturn(List.of(
            new ServiceAuthClient.TenantInfo(other, "sans", List.of("CTC")),
            new ServiceAuthClient.TenantInfo(tenant, "ok", List.of("ETHICS"))));
        when(auth.bearer(tenant)).thenReturn("Bearer t");
        when(ethics.pendingReminders("Bearer t")).thenReturn(List.of(reminder()));
        when(auth.recipients(tenant, "ROLE_CE_SECRETARY")).thenReturn(List.of(new ServiceAuthClient.Recipient(secretary, "s@h.test")));

        job().nightlyReminderTasklet().execute(mock(StepContribution.class), null);

        verify(auth, never()).bearer(other);
        verify(notification).sendNotification(eq("Bearer t"), any());
        verify(ethics).markReminderSent("Bearer t", report, "J-30");
    }

    @Test
    @DisplayName("Envoi impossible : pas d'accusé (le rappel sera réessayé) et le job échoue")
    void noAckWhenNotDelivered() {
        when(auth.tenants()).thenReturn(List.of(new ServiceAuthClient.TenantInfo(tenant, "ko", List.of("ETHICS"))));
        when(auth.bearer(tenant)).thenReturn("Bearer t");
        when(ethics.pendingReminders("Bearer t")).thenReturn(List.of(reminder()));
        when(auth.recipients(tenant, "ROLE_CE_SECRETARY")).thenReturn(List.of(new ServiceAuthClient.Recipient(secretary, "s@h.test")));
        doThrow(new IllegalStateException("smtp")).when(notification).sendNotification(any(), any());

        assertThatThrownBy(() -> job().nightlyReminderTasklet().execute(mock(StepContribution.class), null))
            .isInstanceOf(IllegalStateException.class);
        verify(ethics, never()).markReminderSent(any(), any(), any());
    }

    @Test
    @DisplayName("Aucun destinataire : échec explicite plutôt qu'un rappel perdu")
    void noRecipients() {
        when(auth.tenants()).thenReturn(List.of(new ServiceAuthClient.TenantInfo(tenant, "t", List.of("ETHICS"))));
        when(auth.bearer(tenant)).thenReturn("Bearer t");
        when(ethics.pendingReminders("Bearer t")).thenReturn(List.of(reminder()));
        when(auth.recipients(tenant, "ROLE_CE_SECRETARY")).thenReturn(List.of());

        assertThatThrownBy(() -> job().nightlyReminderTasklet().execute(mock(StepContribution.class), null))
            .isInstanceOf(IllegalStateException.class);
        verify(notification, never()).sendNotification(any(), any());
    }
}
