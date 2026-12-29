package be.clinitrak.auth.service;

import be.clinitrak.auth.security.JwtService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Envoie l'email d'invitation via notification-service avec un jeton de service émis par auth-service lui-même
 * (rôle {@code ROLE_SERVICE_AUTH}, 5 minutes, tenant de l'invité). Un échec n'annule pas l'invitation.
 */
@Slf4j
@Component
public class InvitationMailer {

    private final RestClient rest;
    private final JwtService jwtService;
    private final String acceptUrl;

    /**
     * @param notificationUrl URL de notification-service
     * @param acceptUrl       page d'acceptation du frontend (le jeton y est ajouté en paramètre {@code token})
     * @param jwtService      émetteur de jetons
     */
    public InvitationMailer(@Value("${clinitrak.services.notification-service.url:http://localhost:8090}") String notificationUrl,
                            @Value("${clinitrak.invitations.accept-url:http://localhost:4200/accept-invitation}") String acceptUrl,
                            JwtService jwtService) {
        this.rest = RestClient.builder().baseUrl(notificationUrl).build();
        this.acceptUrl = acceptUrl;
        this.jwtService = jwtService;
    }

    /**
     * @return true si notification-service a accepté la demande
     */
    public boolean send(UUID tenantId, UUID invitationId, String email, String firstName, String tenantName,
                        String rawToken) {
        try {
            UUID serviceUser = UUID.nameUUIDFromBytes("service:auth-service".getBytes(StandardCharsets.UTF_8));
            String bearer = jwtService.generateToken("service:auth-service", serviceUser, tenantId,
                Map.of("roles", List.of("ROLE_SERVICE_AUTH"), "typ", "service"), 300_000);
            rest.post().uri("/api/v1/notifications/send")
                .header("Authorization", "Bearer " + bearer)
                .body(Map.of(
                    "recipientEmail", email,
                    "recipientUserId", invitationId.toString(),   // l'invité n'a pas encore de compte
                    "type", "USER_INVITED",
                    "subject", "[CliniTrak] Invitation à rejoindre " + tenantName,
                    "templateName", "user-invited",
                    "tenantId", tenantId.toString(),
                    "templateVars", Map.of("firstName", firstName, "tenantName", tenantName,
                        "acceptUrl", acceptUrl + "?token=" + rawToken)))
                .retrieve().toBodilessEntity();
            return true;
        } catch (Exception e) {
            // Ne jamais journaliser le jeton ni l'URL d'acceptation
            log.error("Envoi de l'invitation {} impossible : {}", invitationId, e.getMessage());
            return false;
        }
    }
}
