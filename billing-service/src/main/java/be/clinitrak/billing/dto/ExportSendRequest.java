package be.clinitrak.billing.dto;

import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Demande d'envoi d'un export vers une destination.
 *
 * @param destinationId destination
 * @param from          première date d'émission incluse
 * @param to            dernière date incluse (un an maximum)
 */
public record ExportSendRequest(@NotNull UUID destinationId, @NotNull LocalDate from, @NotNull LocalDate to) {
}
