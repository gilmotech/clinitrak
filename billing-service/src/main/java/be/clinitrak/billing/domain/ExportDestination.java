package be.clinitrak.billing.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Destination webhook d'un export : URL https, en-tête d'authentification et jeton chiffré (jamais renvoyé par l'API). */
@Entity
@Table(name = "export_destinations")
@Getter
@Setter
@NoArgsConstructor
public class ExportDestination extends BaseEntity {

    @Column(name = "tenant_id", nullable = false, length = 64, updatable = false)
    private String tenantId;

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Column(name = "url", nullable = false, length = 500)
    private String url;

    @Column(name = "header_name", nullable = false, length = 40)
    private String headerName = "Authorization";

    /** Valeur de l'en-tête, chiffrée (AES-256-GCM) ; null = aucune authentification. */
    @Column(name = "token_encrypted", columnDefinition = "TEXT")
    private String tokenEncrypted;

    /** Secret de signature HMAC-SHA256 du corps envoyé, chiffré ; null = pas de signature. */
    @Column(name = "signing_secret_encrypted", columnDefinition = "TEXT")
    private String signingSecretEncrypted;
}
