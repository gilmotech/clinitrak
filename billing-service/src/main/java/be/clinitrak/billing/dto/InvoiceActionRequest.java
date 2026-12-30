package be.clinitrak.billing.dto;

import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/** Paramètres facultatifs des actions d'émission, de paiement et d'annulation. */
public record InvoiceActionRequest(LocalDate date, @Size(max = 500) String reason) {
}
