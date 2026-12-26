package be.clinitrak.ethics.security;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("JwtService ethics-service — vérification EdDSA (clé publique)")
class JwtServiceAsymmetricTest {

    static final String HMAC = "TW91dmlzLXRlc3QtY2xpbml0cmFrLXNlY3JldC1rZXktbXVzdC1iZS1hdC1sZWFzdC0zMi1ieXRlcw==";

    private static KeyPair pair() throws Exception {
        return KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
    }

    private static String b64(byte[] b) {
        return Base64.getEncoder().encodeToString(b);
    }

    @Test
    @DisplayName("jeton EdDSA valide ; jeton HMAC et jeton d'une autre clé refusés")
    void edDsaOnly() throws Exception {
        KeyPair kp = pair();
        JwtService jwt = new JwtService("", b64(kp.getPublic().getEncoded()));
        UUID tenant = UUID.randomUUID();
        String token = Jwts.builder().subject("a@h.be").claim("tenantId", tenant.toString())
            .claim("roles", List.of("ROLE_X")).signWith(kp.getPrivate(), Jwts.SIG.EdDSA).compact();

        assertThat(jwt.isTokenValid(token)).isTrue();
        assertThat(jwt.extractTenantId(token)).isEqualTo(tenant);
        assertThat(jwt.extractRoles(token)).containsExactly("ROLE_X");

        String hmacToken = Jwts.builder().subject("x").signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(HMAC))).compact();
        assertThat(new JwtService(HMAC, b64(kp.getPublic().getEncoded())).isTokenValid(hmacToken)).isFalse();

        String foreign = Jwts.builder().subject("x").signWith(pair().getPrivate(), Jwts.SIG.EdDSA).compact();
        assertThat(jwt.isTokenValid(foreign)).isFalse();
    }

    @Test
    @DisplayName("mode HMAC historique inchangé ; clé publique illisible = IllegalStateException")
    void legacyAndInvalidKey() {
        JwtService legacy = new JwtService(HMAC, "");
        String token = Jwts.builder().subject("a@h.be").claim("tenantId", UUID.randomUUID().toString())
            .signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(HMAC))).compact();
        assertThat(legacy.isTokenValid(token)).isTrue();
        assertThat(new JwtService(HMAC).isTokenValid(token)).isTrue();

        assertThatThrownBy(() -> new JwtService(HMAC, "pas-une-cle"))
            .isInstanceOf(IllegalStateException.class);
    }
}
