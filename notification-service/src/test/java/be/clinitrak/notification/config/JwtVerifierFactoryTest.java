package be.clinitrak.notification.config;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("JwtVerifierFactory — EdDSA / HMAC")
class JwtVerifierFactoryTest {

    static final String HMAC = "TW91dmlzLXRlc3QtY2xpbml0cmFrLXNlY3JldC1rZXktbXVzdC1iZS1hdC1sZWFzdC0zMi1ieXRlcw==";

    private static KeyPair pair() throws Exception {
        return KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
    }

    private static String hmacToken() {
        return Jwts.builder().subject("x").signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(HMAC))).compact();
    }

    @Test
    @DisplayName("clé publique : jeton EdDSA accepté, jeton HMAC et jeton d'une autre clé refusés")
    void edDsaOnly() throws Exception {
        KeyPair kp = pair();
        String pub = Base64.getEncoder().encodeToString(kp.getPublic().getEncoded());
        var parser = JwtVerifierFactory.parser(HMAC, pub);
        String ok = Jwts.builder().subject("a@h.be").signWith(kp.getPrivate(), Jwts.SIG.EdDSA).compact();
        assertThat(parser.parseSignedClaims(ok).getPayload().getSubject()).isEqualTo("a@h.be");
        assertThatThrownBy(() -> parser.parseSignedClaims(hmacToken())).isInstanceOf(io.jsonwebtoken.JwtException.class);
        String foreign = Jwts.builder().subject("x").signWith(pair().getPrivate(), Jwts.SIG.EdDSA).compact();
        assertThatThrownBy(() -> parser.parseSignedClaims(foreign)).isInstanceOf(io.jsonwebtoken.JwtException.class);
    }

    @Test
    @DisplayName("sans clé publique : HMAC inchangé, EdDSA refusé")
    void hmacMode() throws Exception {
        var parser = JwtVerifierFactory.parser(HMAC, "");
        assertThat(parser.parseSignedClaims(hmacToken()).getPayload().getSubject()).isEqualTo("x");
        String ed = Jwts.builder().subject("x").signWith(pair().getPrivate(), Jwts.SIG.EdDSA).compact();
        assertThatThrownBy(() -> parser.parseSignedClaims(ed)).isInstanceOf(io.jsonwebtoken.JwtException.class);
    }

    @Test
    @DisplayName("clé publique illisible : IllegalStateException")
    void unreadableKey() {
        assertThatThrownBy(() -> JwtVerifierFactory.parser(HMAC, "pas-une-cle"))
                .isInstanceOf(IllegalStateException.class);
    }
}
