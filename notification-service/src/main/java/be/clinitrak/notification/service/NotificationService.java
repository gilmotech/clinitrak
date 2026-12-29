package be.clinitrak.notification.service;

import be.clinitrak.notification.domain.entity.Notification;
import be.clinitrak.notification.domain.repository.NotificationRepository;
import be.clinitrak.notification.dto.NotificationResponse;
import be.clinitrak.notification.dto.SendNotificationRequest;
import be.clinitrak.notification.dto.SseEvent;
import be.clinitrak.notification.exception.NotificationException;
import be.clinitrak.notification.exception.NotificationNotFoundException;
import be.clinitrak.notification.sse.SseEmitterRegistry;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Service métier du notification-service.
 * Orchestre l'envoi d'emails, la persistance des notifications en base
 * et la diffusion SSE en temps réel.
 */
@Slf4j
@Service
@Transactional
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final EmailService emailService;
    private final SseEmitterRegistry sseEmitterRegistry;

    private static final java.util.regex.Pattern TEMPLATE_NAME = java.util.regex.Pattern.compile("[a-z0-9][a-z0-9-]{0,60}");

    /**
     * Envoie une notification : persistance, e-mail, puis push SSE.
     *
     * <p>Le tenant enregistré est celui de l'appelant ; seul un SUPER_ADMIN peut en désigner un autre. L'e-mail est
     * envoyé de façon synchrone (avec reprises) et {@code emailSent} reflète le résultat réel : un échec définitif
     * laisse la notification enregistrée avec {@code emailSent = false}.
     *
     * @param request paramètres de la notification
     * @param caller  tenant de l'appelant (jeton)
     * @param superAdmin vrai si l'appelant est SUPER_ADMIN
     * @return la notification créée
     * @throws NotificationException 400 si le modèle est inconnu, 403 si le tenant demandé n'est pas celui de l'appelant
     */
    public NotificationResponse send(SendNotificationRequest request, String callerTenant, boolean superAdmin) {
        boolean explicit = request.templateName() != null && !request.templateName().isBlank();
        String templateName = explicit ? request.templateName() : request.type().name().toLowerCase().replace('_', '-');
        boolean templateExists = TEMPLATE_NAME.matcher(templateName).matches()
                && new org.springframework.core.io.ClassPathResource("templates/email/" + templateName + ".html").exists();
        if (explicit && !templateExists) {
            throw new NotificationException("Modèle d'e-mail inconnu : " + templateName, org.springframework.http.HttpStatus.BAD_REQUEST);
        }
        // type sans modèle (ex. MEETING_REMINDER, TASK_ASSIGNED) : notification dans l'application seulement
        UUID tenantId;
        if (superAdmin) {
            tenantId = request.tenantId();
        } else {
            UUID own;
            try {
                own = callerTenant == null ? null : UUID.fromString(callerTenant);
            } catch (IllegalArgumentException e) {
                own = null;
            }
            if (own == null) {
                throw new NotificationException("Jeton sans établissement", org.springframework.http.HttpStatus.FORBIDDEN);
            }
            if (request.tenantId() != null && !request.tenantId().equals(own)) {
                throw new NotificationException("Envoi limité à votre établissement", org.springframework.http.HttpStatus.FORBIDDEN);
            }
            tenantId = own;
        }

        Notification saved = notificationRepository.save(Notification.builder()
                .recipientUserId(request.recipientUserId())
                .tenantId(tenantId)
                .type(request.type())
                .subject(request.subject())
                .message(request.subject()) // Message court = sujet par défaut
                .templateName(templateName)
                .targetUrl(request.targetUrl())
                .build());

        boolean sent = false;
        try {
            sent = templateExists && emailService.sendEmail(request.recipientEmail(), request.subject(), templateName, request.templateVars());
        } catch (Exception ex) {
            log.error("Échec de l'envoi de l'e-mail de la notification {} : {}", saved.getId(), ex.getMessage());
        }
        if (sent) {
            saved.setEmailSent(true);
            saved.setEmailSentAt(LocalDateTime.now());
            saved = notificationRepository.save(saved);
        }

        sseEmitterRegistry.sendToUser(request.recipientUserId(),
                new SseEvent(saved.getId().toString(), request.type().name(), request.subject()));
        log.info("Notification créée : id={}, type={}, emailSent={}", saved.getId(), request.type(), sent);
        return toResponse(saved);
    }

    /**
     * Récupère les notifications paginées de l'utilisateur connecté.
     *
     * @param userId   identifiant de l'utilisateur
     * @param pageable paramètres de pagination
     * @return page de notifications
     */
    @Transactional(readOnly = true)
    public Page<NotificationResponse> findMyNotifications(UUID userId, Pageable pageable) {
        return notificationRepository.findByRecipientUserId(userId, pageable)
                .map(this::toResponse);
    }

    /**
     * Marque une notification comme lue.
     *
     * @param id     identifiant de la notification
     * @param userId identifiant de l'utilisateur (vérification d'autorisation)
     * @return notification mise à jour
     * @throws NotificationNotFoundException si la notification n'existe pas ou n'appartient pas à l'utilisateur
     */
    public NotificationResponse markAsRead(UUID id, UUID userId) {
        Notification notification = notificationRepository.findActiveById(id)
                .orElseThrow(() -> new NotificationNotFoundException(id));

        if (!notification.getRecipientUserId().equals(userId)) {
            throw new NotificationNotFoundException(id);
        }

        notification.setRead(true);
        notification.setReadAt(LocalDateTime.now());
        Notification updated = notificationRepository.save(notification);
        log.debug("Notification {} marquée comme lue par {}", id, userId);
        return toResponse(updated);
    }

    /**
     * Compte les notifications non lues de l'utilisateur.
     *
     * @param userId identifiant de l'utilisateur
     * @return nombre de notifications non lues
     */
    @Transactional(readOnly = true)
    public long countUnread(UUID userId) {
        return notificationRepository.countByRecipientUserIdAndReadFalseAndDeletedAtIsNull(userId);
    }

    /**
     * Marque toutes les notifications de l'utilisateur comme lues.
     *
     * @param userId identifiant de l'utilisateur
     */
    public void markAllAsRead(UUID userId) {
        int n = notificationRepository.markAllRead(userId, LocalDateTime.now());
        log.debug("{} notification(s) marquée(s) comme lues pour l'utilisateur {}", n, userId);
    }

    // -------------------------------------------------------------------------
    // Méthodes privées
    // -------------------------------------------------------------------------

    private NotificationResponse toResponse(Notification notification) {
        return new NotificationResponse(
                notification.getId(),
                notification.getType(),
                notification.getSubject(),
                notification.getMessage(),
                notification.isRead(),
                notification.getReadAt(),
                notification.getCreatedAt(),
                notification.getTargetUrl());
    }
}
