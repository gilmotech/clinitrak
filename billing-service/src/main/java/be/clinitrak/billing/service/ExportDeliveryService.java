package be.clinitrak.billing.service;

import be.clinitrak.billing.crypto.SecretCipher;
import be.clinitrak.billing.domain.ExportDelivery;
import be.clinitrak.billing.domain.ExportDeliveryRepository;
import be.clinitrak.billing.domain.ExportDestination;
import be.clinitrak.billing.dto.ExportDeliveryResponse;
import be.clinitrak.billing.dto.ExportProfileResponse;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.billing.export.WebhookSender;
import be.clinitrak.billing.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Envoie un export (profil + période) vers une destination webhook et garde la trace de l'envoi. L'envoi est une action explicite
 * d'un utilisateur financier : rien ne part automatiquement. Le fichier, le jeton et la réponse distante ne sont ni journalisés ni stockés.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ExportDeliveryService {

    /** Nombre d'envois renvoyés par l'historique. */
    public static final int HISTORY_SIZE = 50;

    private final ExportProfileService profiles;
    private final ExportDestinationService destinations;
    private final ExportDeliveryRepository deliveries;
    private final SecretCipher cipher;
    private final WebhookSender sender;

    /**
     * @param profileId     profil à rejouer
     * @param destinationId destination
     * @param from          première date d'émission incluse
     * @param to            dernière date incluse
     * @return la trace de l'envoi (statut SENT ou FAILED) ; les erreurs de saisie (profil, destination, période) lèvent une exception
     */
    public ExportDeliveryResponse send(UUID profileId, UUID destinationId, LocalDate from, LocalDate to) {
        return send(profileId, destinationId, from, to, "MANUAL");
    }

    /**
     * @param trigger {@code MANUAL} (bouton) ou {@code SCHEDULED} (envoi planifié)
     * @see #send(UUID, UUID, LocalDate, LocalDate)
     */
    public ExportDeliveryResponse send(UUID profileId, UUID destinationId, LocalDate from, LocalDate to, String trigger) {
        ExportDestination destination = destinations.find(destinationId);
        ExportProfileService.ProfileFile file = profiles.run(profileId, from, to, true);   // envoi sortant : jamais de champ sensible
        ExportProfileResponse profile = profiles.list().stream().filter(p -> p.id().equals(profileId)).findFirst()
            .orElseThrow(() -> new BillingException("Profil d'export introuvable", org.springframework.http.HttpStatus.NOT_FOUND));
        String headerValue = destination.getTokenEncrypted() == null ? null : cipher.decrypt(destination.getTokenEncrypted());
        String signingSecret = destination.getSigningSecretEncrypted() == null ? null : cipher.decrypt(destination.getSigningSecretEncrypted());
        WebhookSender.Result result = sender.send(destination.getUrl(), destination.getHeaderName(), headerValue, signingSecret,
            file.filename(), file.contentType(), file.content());

        ExportDelivery d = new ExportDelivery();
        d.setTenantId(tenant());
        d.setProfileName(profile.name());
        d.setDestinationName(destination.getName());
        d.setPeriodFrom(from);
        d.setPeriodTo(to);
        d.setStatus(result.ok() ? "SENT" : "FAILED");
        d.setHttpStatus(result.httpStatus());
        d.setBytesSent(result.ok() ? file.content().length : 0);
        d.setError(result.error());
        d.setSentBy(Caller.name());
        d.setAttempts(result.attempts());
        d.setTriggerType(trigger);
        log.info("Envoi d'export « {} » vers « {} » ({}) : {} (HTTP {}, {} tentative(s))", profile.name(), destination.getName(), trigger,
            d.getStatus(), result.httpStatus(), result.attempts());
        return ExportDeliveryResponse.of(deliveries.save(d));
    }

    /** @return les {@value #HISTORY_SIZE} derniers envois de l'établissement */
    public List<ExportDeliveryResponse> history() {
        return deliveries.recent(tenant(), PageRequest.of(0, HISTORY_SIZE)).stream().map(ExportDeliveryResponse::of).toList();
    }

    private static String tenant() {
        String tenant = TenantContext.get();
        if (tenant == null || tenant.isBlank()) {
            throw new BillingException("Tenant non résolu", org.springframework.http.HttpStatus.FORBIDDEN);
        }
        return tenant;
    }
}
