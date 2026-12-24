package be.clinitrak.notification.config;

import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;

import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;

/**
 * Construit le vérificateur de JWT : clé publique Ed25519 (EdDSA) si elle est configurée,
 * sinon secret HMAC historique. Quand la clé publique est fournie, aucun repli HMAC n'existe :
 * un jeton HS256 est refusé.
 */
public final class JwtVerifierFactory {

    private JwtVerifierFactory() {
    }

    /**
     * Construit le parser de JWT.
     *
     * @param secret    secret HMAC Base64 (utilisé uniquement si {@code publicKey} est vide)
     * @param publicKey clé publique Ed25519 X.509 DER encodée en Base64, ou vide
     * @return parser configuré
     * @throws IllegalStateException si la clé publique est illisible
     */
    public static JwtParser parser(String secret, String publicKey) {
        if (publicKey != null && !publicKey.isBlank()) {
            return Jwts.parser().verifyWith(parsePublicKey(publicKey)).build();
        }
        return Jwts.parser().verifyWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(secret))).build();
    }

    /**
     * Décode une clé publique Ed25519.
     *
     * @param base64 clé X.509 DER encodée en Base64
     * @return la clé publique
     * @throws IllegalStateException si la clé est illisible
     */
    static PublicKey parsePublicKey(String base64) {
        try {
            return KeyFactory.getInstance("Ed25519")
                    .generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(base64.trim())));
        } catch (Exception e) {
            throw new IllegalStateException("Clé publique JWT illisible (attendu : Ed25519 X.509 DER en Base64)", e);
        }
    }
}
