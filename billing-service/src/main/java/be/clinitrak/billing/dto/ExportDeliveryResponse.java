package be.clinitrak.billing.dto;

import be.clinitrak.billing.domain.ExportDelivery;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

/** Résultat d'un envoi d'export. */
public record ExportDeliveryResponse(UUID id, String profileName, String destinationName, LocalDate periodFrom, LocalDate periodTo,
                                     String status, Integer httpStatus, long bytesSent, String error, String sentBy,
                                     LocalDateTime createdAt, int attempts, String trigger) {

    /** @return la représentation API d'un envoi */
    public static ExportDeliveryResponse of(ExportDelivery d) {
        return new ExportDeliveryResponse(d.getId(), d.getProfileName(), d.getDestinationName(), d.getPeriodFrom(), d.getPeriodTo(),
            d.getStatus(), d.getHttpStatus(), d.getBytesSent(), d.getError(), d.getSentBy(), d.getCreatedAt(), d.getAttempts(),
            d.getTriggerType());
    }
}
