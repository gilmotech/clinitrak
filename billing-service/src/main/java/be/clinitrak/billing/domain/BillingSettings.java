package be.clinitrak.billing.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Coordonnées du vendeur et options d'impression des factures d'un tenant. */
@Entity
@Table(name = "billing_settings")
@Getter
@Setter
@NoArgsConstructor
public class BillingSettings extends BaseEntity {

    @Column(name = "tenant_id", nullable = false, length = 64, updatable = false)
    private String tenantId;

    @Column(name = "seller_name", nullable = false)
    private String sellerName;

    @Column(name = "seller_address", nullable = false, length = 500)
    private String sellerAddress;

    @Column(name = "seller_vat", nullable = false, length = 30)
    private String sellerVat;

    @Column(name = "seller_iban", length = 40)
    private String sellerIban;

    @Column(name = "seller_bic", length = 20)
    private String sellerBic;

    @Column(name = "payment_terms", length = 500)
    private String paymentTerms;

    /** Mention imprimée quand une ligne est à 0 % de TVA (base légale de l'exonération). */
    @Column(name = "vat_exemption_note", length = 500)
    private String vatExemptionNote;

    @Column(name = "footer_note", length = 500)
    private String footerNote;

    /** Imprime la communication structurée belge (+++xxx/xxxx/xxxxx+++) dérivée du numéro. */
    /** Rôle des utilisateurs prévenus par e-mail quand des brouillons d'échéances sont créés ; null = aucun e-mail. */
    @Column(name = "draft_notification_role", length = 40)
    private String draftNotificationRole;

    @Column(name = "structured_communication", nullable = false)
    private boolean structuredCommunication;
}
