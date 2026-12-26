package be.clinitrak.ctc.dto;

import be.clinitrak.ctc.domain.enums.BillingSchedule;
import be.clinitrak.ctc.domain.enums.ContractType;
import be.clinitrak.ctc.domain.enums.Currency;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * DTO de modification d'un contrat financier (remplacement des champs éditables).
 *
 * @param contractType    type de contrat (obligatoire)
 * @param contractDate    date du contrat (obligatoire)
 * @param amount          montant (obligatoire, positif ou nul)
 * @param currency        devise (EUR si null)
 * @param billingSchedule périodicité de facturation
 * @param paymentTerms    conditions de paiement
 */
public record FinancialContractUpdateRequest(
    @NotNull ContractType contractType,
    @NotNull LocalDate contractDate,
    @NotNull @PositiveOrZero BigDecimal amount,
    Currency currency,
    BillingSchedule billingSchedule,
    String paymentTerms
) {}
