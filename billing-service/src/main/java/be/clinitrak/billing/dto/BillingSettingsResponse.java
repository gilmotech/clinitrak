package be.clinitrak.billing.dto;

import be.clinitrak.billing.domain.BillingSettings;

/** Paramètres renvoyés à l'API. */
public record BillingSettingsResponse(
    String sellerName, String sellerAddress, String sellerVat, String sellerIban, String sellerBic,
    String paymentTerms, String vatExemptionNote, String footerNote, boolean structuredCommunication,
    String draftNotificationRole) {

    /**
     * @param s paramètres
     * @return leur représentation API
     */
    public static BillingSettingsResponse of(BillingSettings s) {
        return new BillingSettingsResponse(s.getSellerName(), s.getSellerAddress(), s.getSellerVat(), s.getSellerIban(),
            s.getSellerBic(), s.getPaymentTerms(), s.getVatExemptionNote(), s.getFooterNote(), s.isStructuredCommunication(),
            s.getDraftNotificationRole());
    }
}
