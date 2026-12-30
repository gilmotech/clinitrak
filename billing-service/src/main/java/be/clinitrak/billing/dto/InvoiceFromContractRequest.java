package be.clinitrak.billing.dto;

import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Génération d'un brouillon d'échéance depuis un contrat CTC.
 *
 * @param contractId   contrat source (ctc-service), doit être {@code ACTIVE}
 * @param installments nombre d'échéances en lesquelles le montant du contrat est étalé
 * @param customerName client facturé (le contrat n'en porte pas)
 * @param vatRate      taux de TVA appliqué
 * @param dueDate      échéance de paiement (facultative)
 */
public record InvoiceFromContractRequest(
    @NotNull UUID contractId,
    @NotNull @Min(1) @Max(120) Integer installments,
    @NotBlank @Size(max = 255) String customerName,
    @Size(max = 30) String customerVat,
    @Size(max = 500) String customerAddress,
    @NotNull @DecimalMin("0.00") @DecimalMax("100.00") BigDecimal vatRate,
    LocalDate dueDate) {
}
