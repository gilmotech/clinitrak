package be.clinitrak.auth.bootstrap;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Propriétés {@code clinitrak.bootstrap} : amorçage du premier SUPER_ADMIN au démarrage.
 *
 * @param adminEmail    email du premier administrateur (vide = amorçage désactivé)
 * @param adminPassword mot de passe initial (vide = amorçage désactivé) ; jamais journalisé
 * @param tenantSlug    slug du tenant d'accueil ; vide = le tenant unique s'il n'y en a qu'un, sinon erreur
 */
@ConfigurationProperties(prefix = "clinitrak.bootstrap")
public record BootstrapProperties(
    @DefaultValue("") String adminEmail,
    @DefaultValue("") String adminPassword,
    @DefaultValue("") String tenantSlug
) {

    /** @return true si l'email et le mot de passe d'amorçage sont fournis */
    public boolean enabled() {
        return adminEmail != null && !adminEmail.isBlank() && adminPassword != null && !adminPassword.isBlank();
    }

    /** Évite toute fuite du mot de passe via toString(). */
    @Override
    public String toString() {
        return "BootstrapProperties[adminEmail=" + adminEmail + ", tenantSlug=" + tenantSlug + "]";
    }
}
