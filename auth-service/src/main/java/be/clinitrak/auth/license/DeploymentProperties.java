package be.clinitrak.auth.license;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Propriétés {@code clinitrak.deployment}.
 *
 * @param mode         {@link DeploymentMode} (défaut SAAS)
 * @param licenseFile  chemin du fichier de licence (mode ON_PREMISE)
 * @param publicKey    clé publique Ed25519 (X.509 DER, Base64) qui vérifie la signature des licences
 * @param graceDays    jours de grâce après la fin de licence (fonctionnement normal, alertes)
 * @param readOnlyDays jours de lecture seule après la grâce (aucune écriture) ; ensuite les modules sont refusés
 */
@ConfigurationProperties(prefix = "clinitrak.deployment")
public record DeploymentProperties(
    @DefaultValue("SAAS") DeploymentMode mode,
    @DefaultValue("./license/clinitrak.license") String licenseFile,
    @DefaultValue("") String publicKey,
    @DefaultValue("30") int graceDays,
    @DefaultValue("60") int readOnlyDays
) {

    /** @return true en installation locale */
    public boolean onPremise() {
        return mode == DeploymentMode.ON_PREMISE;
    }
}
