package be.clinitrak.pharmacy.security;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("pharmacy-service JwtService — vérification EdDSA (clé publique)")
class JwtServiceAsymmetricTest {

    static final String HMAC = "TW91dmlzLXRlc3QtY2xpbml0cmFrLXNlY3JldC1rZXktbXVzdC1iZS1hdC1sZWFzdC0zMi1ieXRlcw==";

    private static KeyPair pair() throws Exception {
        return KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
    }

    private static String b64(byte[] b) {
        return Base64.getEncoder().encodeToString(b);
    }

    private static String claimsToken(io.jsonwebtoken.JwtBuilder b, UUID tenant) {
        return b.subject("a@h.be").claim("tenantId", tenant.toString())
            .claim("userId", UUID.randomUUID().toString()).claim("roles", List.of("ROLE_X"))
            .expiration(new Date(System.currentTimeMillis() + 60000)).compact();
    }

    @Test
    @DisplayName("jeton EdDSA valide, jeton HMAC et jeton d'une autre clé refusés")
    void acceptsEdDsaOnly() throws Exception {
        KeyPair kp = pair();
        JwtService jwt = new JwtService(HMAC, b64(kp.getPublic().getEncoded()));
        UUID tenant = UUID.randomUUID();
        String token = claimsToken(Jwts.builder().signWith(kp.getPrivate(), Jwts.SIG.EdDSA), tenant);
        assertThat(jwt.isTokenValid(token)).isTrue();
        assertThat(jwt.extractTenantId(token)).isEqualTo(tenant);
        assertThat(jwt.extractRoles(token)).containsExactly("ROLE_X");

        String hmac = claimsToken(Jwts.builder().signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(HMAC))), tenant);
        assertThat(jwt.isTokenValid(hmac)).isFalse();
        String foreign = claimsToken(Jwts.builder().signWith(pair().getPrivate(), Jwts.SIG.EdDSA), tenant);
        assertThat(jwt.isTokenValid(foreign)).isFalse();
    }

    @Test
    @DisplayName("sans clé publique : HMAC historique inchangé ; clé illisible = IllegalStateException")
    void legacyHmacAndBadKey() throws Exception {
        UUID tenant = UUID.randomUUID();
        String hmac = claimsToken(Jwts.builder().signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(HMAC))), tenant);
        assertThat(new JwtService(HMAC, "").isTokenValid(hmac)).isTrue();
        assertThat(new JwtService(HMAC).isTokenValid(hmac)).isTrue();
        assertThat(new JwtService(HMAC, "").isTokenValid(
            claimsToken(Jwts.builder().signWith(pair().getPrivate(), Jwts.SIG.EdDSA), tenant))).isFalse();

        assertThatThrownBy(() -> new JwtService(HMAC, "pas-une-cle"))
            .isInstanceOf(IllegalStateException.class);
    }
}
