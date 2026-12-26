package be.clinitrak.auth.security;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("JwtService — signature EdDSA (clé asymétrique)")
class JwtServiceAsymmetricTest {

    static final String HMAC = "TW91dmlzLXRlc3QtY2xpbml0cmFrLXNlY3JldC1rZXktbXVzdC1iZS1hdC1sZWFzdC0zMi1ieXRlcw==";

    private static KeyPair pair() throws Exception {
        return KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
    }

    private static String b64(byte[] b) {
        return Base64.getEncoder().encodeToString(b);
    }

    @Test
    @DisplayName("signe en EdDSA : un service qui ne connaît que la clé publique vérifie, le secret HMAC n'est pas accepté")
    void signsWithEdDsa() throws Exception {
        KeyPair kp = pair();
        JwtService jwt = new JwtService(HMAC, 900000, b64(kp.getPrivate().getEncoded()), b64(kp.getPublic().getEncoded()));
        UUID tenant = UUID.randomUUID();
        String token = jwt.generateAccessToken("a@h.be", UUID.randomUUID(), tenant, Map.of("roles", List.of("ROLE_X")));

        // vérification par un tiers : clé publique seule
        var claims = Jwts.parser().verifyWith(kp.getPublic()).build().parseSignedClaims(token);
        assertThat(claims.getHeader().getAlgorithm()).isEqualTo("EdDSA");
        assertThat(claims.getPayload().get("tenantId")).isEqualTo(tenant.toString());
        assertThat(jwt.isTokenValid(token)).isTrue();

        // un jeton HMAC (ancien mode, ou forgé avec le secret) est refusé
        String hmacToken = Jwts.builder().subject("x").signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(HMAC))).compact();
        assertThat(jwt.isTokenValid(hmacToken)).isFalse();
        // un jeton signé par une autre clé est refusé
        String foreign = Jwts.builder().subject("x").signWith(pair().getPrivate(), Jwts.SIG.EdDSA).compact();
        assertThat(jwt.isTokenValid(foreign)).isFalse();
    }

    @Test
    @DisplayName("sans clés : HMAC historique ; une seule des deux clés est une erreur de configuration")
    void legacyAndMisconfiguration() throws Exception {
        JwtService legacy = new JwtService(HMAC, 900000);
        String token = legacy.generateAccessToken("a@h.be", UUID.randomUUID(), UUID.randomUUID(), Map.of());
        assertThat(legacy.isTokenValid(token)).isTrue();
        assertThat(Jwts.parser().verifyWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(HMAC))).build()
            .parseSignedClaims(token).getHeader().getAlgorithm()).startsWith("HS");

        assertThatThrownBy(() -> new JwtService(HMAC, 900000, b64(pair().getPrivate().getEncoded()), ""))
            .isInstanceOf(IllegalStateException.class);
    }
}
