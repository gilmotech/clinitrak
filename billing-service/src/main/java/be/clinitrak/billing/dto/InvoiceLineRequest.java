package be.clinitrak.billing.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/**
 * Ligne saisie. Le taux de TVA est fourni explicitement : aucun taux par défaut n'est supposé (0 pour une exonération).
 */
public record InvoiceLineRequest(
    @NotBlank @Size(max = 500) String description,
    @NotNull @DecimalMin(value = "0.001") @DecimalMax("999999999") BigDecimal quantity,
    @NotNull @DecimalMin("0.00") @DecimalMax("999999999999") BigDecimal unitPrice,
    @NotNull @DecimalMin("0.00") @DecimalMax("100.00") BigDecimal vatRate) {
}
