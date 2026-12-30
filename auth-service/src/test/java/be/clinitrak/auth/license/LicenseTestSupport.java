package be.clinitrak.auth.license;

import io.jsonwebtoken.Jwts;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.time.LocalDate;
import java.util.Base64;
import java.util.List;
import java.util.Map;

/** Outils de test : génération de clés Ed25519 et signature de licences. */
final class LicenseTestSupport {

    private LicenseTestSupport() {
    }

    static KeyPair newKeyPair() throws Exception {
        return KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
    }

    static String publicKeyBase64(KeyPair pair) {
        return Base64.getEncoder().encodeToString(pair.getPublic().getEncoded());
    }

    static String sign(KeyPair pair, String tenantSlug, LocalDate from, LocalDate until, List<Map<String, Object>> modules) {
        return Jwts.builder().subject("LIC-1")
            .claim("customer", "Hôpital X").claim("tenantSlug", tenantSlug)
            .claim("validFrom", from.toString()).claim("validUntil", until.toString())
            .claim("modules", modules).claim("limits", Map.of("maxUsers", 50))
            .signWith(pair.getPrivate(), Jwts.SIG.EdDSA).compact();
    }
}
