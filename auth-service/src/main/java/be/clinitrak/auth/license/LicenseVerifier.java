package be.clinitrak.auth.license;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;

import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.spec.X509EncodedKeySpec;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;

/**
 * Vérifie une licence : JWS compact signé en EdDSA (Ed25519) dont la charge utile contient
 * {@code sub} (licenseId), {@code customer}, {@code tenantSlug}, {@code validFrom}, {@code validUntil}
 * (dates ISO), {@code modules} ([{code, validUntil?, options?}]) et {@code limits}.
 *
 * <p>Aucune claim {@code exp} : la validité (grâce, lecture seule) est gérée par {@link LicenseService}.
 */
public final class LicenseVerifier {

    private LicenseVerifier() {
    }

    /**
     * Décode une clé publique Ed25519.
     *
     * @param base64X509 clé publique en X.509 DER encodé en Base64
     * @return la clé
     * @throws InvalidLicenseException si la clé est absente ou illisible
     */
    public static PublicKey parsePublicKey(String base64X509) {
        if (base64X509 == null || base64X509.isBlank()) {
            throw new InvalidLicenseException("Clé publique de licence non configurée (clinitrak.deployment.public-key)");
        }
        try {
            return KeyFactory.getInstance("Ed25519")
                .generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(base64X509.trim())));
        } catch (Exception e) {
            throw new InvalidLicenseException("Clé publique de licence illisible", e);
        }
    }

    /**
     * Vérifie la signature et extrait la licence.
     *
     * @param jws       licence (JWS compact)
     * @param publicKey clé publique du vendeur
     * @return licence vérifiée
     * @throws InvalidLicenseException si la signature est invalide ou le contenu incohérent
     */
    @SuppressWarnings("unchecked")
    public static License verify(String jws, PublicKey publicKey) {
        Claims c;
        try {
            c = Jwts.parser().verifyWith(publicKey).build().parseSignedClaims(jws.trim()).getPayload();
        } catch (JwtException | IllegalArgumentException e) {
            throw new InvalidLicenseException("Licence invalide ou signature incorrecte", e);
        }
        try {
            List<License.Module> modules = new ArrayList<>();
            for (Object o : (List<Object>) c.get("modules", List.class)) {
                Map<String, Object> m = (Map<String, Object>) o;
                modules.add(new License.Module((String) m.get("code"),
                    m.get("validUntil") != null ? LocalDate.parse((String) m.get("validUntil")) : null,
                    (Map<String, Object>) m.get("options")));
            }
            License license = new License(c.getSubject(), c.get("customer", String.class),
                c.get("tenantSlug", String.class),
                LocalDate.parse(c.get("validFrom", String.class)), LocalDate.parse(c.get("validUntil", String.class)),
                List.copyOf(modules), c.get("limits", Map.class) != null ? c.get("limits", Map.class) : Map.of());
            if (license.licenseId() == null || license.tenantSlug() == null || license.modules().isEmpty()
                || license.validUntil().isBefore(license.validFrom())) {
                throw new InvalidLicenseException("Licence incohérente (identifiant, tenant, modules ou dates)");
            }
            return license;
        } catch (InvalidLicenseException e) {
            throw e;
        } catch (Exception e) {
            throw new InvalidLicenseException("Contenu de licence illisible", e);
        }
    }
}
