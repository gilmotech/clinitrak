package be.clinitrak.ctc.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Plan de facturation d'un contrat : client, taux de TVA et échéances. La somme des échéances doit égaler le montant
 * du contrat ; le plan n'est modifiable que tant que le contrat est en DRAFT.
 */
public record BillingPlanRequest(
    @NotBlank @Size(max = 255) String customerName,
    @Size(max = 30) String customerVat,
    @Size(max = 500) String customerAddress,
    @NotNull @DecimalMin("0.00") @DecimalMax("100.00") BigDecimal vatRate,
    @NotEmpty @Size(max = 120) List<@Valid Installment> installments) {

    /** Une échéance. */
    public record Installment(
        @Size(max = 255) String label,
        @NotNull LocalDate dueDate,
        @NotNull @DecimalMin("0.01") @DecimalMax("999999999999") BigDecimal amount) {
    }
}
