package be.clinitrak.billing.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Paramètres du vendeur imprimés sur les factures. Nom, adresse et numéro de TVA sont obligatoires : une facture
 * sans identité du vendeur n'est pas valable.
 */
public record BillingSettingsRequest(
    @NotBlank @Size(max = 255) String sellerName,
    @NotBlank @Size(max = 500) String sellerAddress,
    @NotBlank @Size(max = 30) String sellerVat,
    @Size(max = 40) String sellerIban,
    @Size(max = 20) String sellerBic,
    @Size(max = 500) String paymentTerms,
    @Size(max = 500) String vatExemptionNote,
    @Size(max = 500) String footerNote,
    boolean structuredCommunication,
    @Size(max = 40) String draftNotificationRole) {
}
