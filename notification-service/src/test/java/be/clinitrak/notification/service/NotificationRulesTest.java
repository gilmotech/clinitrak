package be.clinitrak.notification.service;

import be.clinitrak.notification.domain.entity.Notification;
import be.clinitrak.notification.domain.enums.NotificationType;
import be.clinitrak.notification.domain.repository.NotificationRepository;
import be.clinitrak.notification.dto.SendNotificationRequest;
import be.clinitrak.notification.exception.NotificationException;
import be.clinitrak.notification.sse.SseEmitterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Tenant d'envoi, modèles d'e-mail et état réel de l'envoi. */
@ExtendWith(MockitoExtension.class)
@DisplayName("Notifications — règles d'envoi")
class NotificationRulesTest {

    @Mock NotificationRepository repo;
    @Mock EmailService email;
    @Mock SseEmitterRegistry sse;
    NotificationService service;
    final UUID tenant = UUID.randomUUID();
    final UUID other = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        service = new NotificationService(repo, email, sse);
        lenient().when(repo.save(any())).thenAnswer(i -> {
            Notification n = i.getArgument(0);
            if (n.getId() == null) {
                n.setId(UUID.randomUUID());
            }
            return n;
        });
    }

    private SendNotificationRequest req(String template, UUID tenantId, NotificationType type) {
        return new SendNotificationRequest("a@h.test", UUID.randomUUID(), type, "Sujet", template, Map.of(), tenantId);
    }

    @Test
    @DisplayName("Un non super-admin ne peut écrire que dans son établissement ; sans claim : 403")
    void tenantRule() {
        assertThatThrownBy(() -> service.send(req(null, other, NotificationType.STOCK_ALERT), tenant.toString(), false))
            .isInstanceOf(NotificationException.class);
        assertThatThrownBy(() -> service.send(req(null, null, NotificationType.STOCK_ALERT), null, false))
            .isInstanceOf(NotificationException.class);
        verify(repo, never()).save(any());

        service.send(req(null, null, NotificationType.STOCK_ALERT), tenant.toString(), false);
        ArgumentCaptor<Notification> c = ArgumentCaptor.forClass(Notification.class);
        verify(repo, atLeastOnce()).save(c.capture());
        assertThat(c.getAllValues().get(0).getTenantId()).isEqualTo(tenant);

        service.send(req(null, other, NotificationType.STOCK_ALERT), null, true);   // super-admin : tenant désigné
    }

    @Test
    @DisplayName("emailSent reflète l'envoi réel : échec définitif → false")
    void emailSentReflectsResult() {
        when(email.sendEmail(any(), any(), eq("stock-alert"), any())).thenReturn(false);
        assertThat(service.send(req(null, null, NotificationType.STOCK_ALERT), tenant.toString(), false)).isNotNull();
        ArgumentCaptor<Notification> c = ArgumentCaptor.forClass(Notification.class);
        verify(repo, atLeastOnce()).save(c.capture());
        assertThat(c.getValue().isEmailSent()).isFalse();
        verify(sse).sendToUser(any(), any());   // la notification dans l'application part quand même
    }

    @Test
    @DisplayName("Modèle explicite inconnu ou hors format : 400 ; type sans modèle : notification interne seulement")
    void templates() {
        assertThatThrownBy(() -> service.send(req("../../etc/passwd", null, NotificationType.STOCK_ALERT), tenant.toString(), false))
            .isInstanceOf(NotificationException.class);
        assertThatThrownBy(() -> service.send(req("inexistant", null, NotificationType.STOCK_ALERT), tenant.toString(), false))
            .isInstanceOf(NotificationException.class);

        service.send(req(null, null, NotificationType.MEETING_REMINDER), tenant.toString(), false);
        verify(email, never()).sendEmail(any(), any(), any(), any());
    }

    @Test
    @DisplayName("Tout marquer comme lu : une seule requête")
    void markAll() {
        UUID u = UUID.randomUUID();
        service.markAllAsRead(u);
        verify(repo).markAllRead(eq(u), any());
    }
}
