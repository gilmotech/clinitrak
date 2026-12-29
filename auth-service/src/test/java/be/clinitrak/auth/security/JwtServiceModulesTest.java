package be.clinitrak.auth.security;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import io.jsonwebtoken.io.Decoders;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import javax.crypto.SecretKey;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("JwtService — claim modules")
class JwtServiceModulesTest {

    private static final String SECRET = Base64.getEncoder()
        .encodeToString("0123456789abcdef0123456789abcdef0123456789abcdef".getBytes());
    private final JwtService jwtService = new JwtService(SECRET, 900_000);

    @Test
    @DisplayName("la claim modules est émise et relue")
    void claimRoundTrip() {
        String token = jwtService.generateAccessToken("a@b.be", UUID.randomUUID(), UUID.randomUUID(),
            Map.of("modules", List.of("CTC", "ETHICS")));
        assertThat(jwtService.isTokenValid(token)).isTrue();
        assertThat(jwtService.extractModules(token)).containsExactly("CTC", "ETHICS");
    }

    @Test
    @DisplayName("token ancien sans claim : aucun module (et token toujours valide)")
    void legacyTokenWithoutClaim() {
        SecretKey key = Keys.hmacShaKeyFor(Decoders.BASE64.decode(SECRET));
        String legacy = Jwts.builder().subject("a@b.be")
            .claim("userId", UUID.randomUUID().toString()).claim("tenantId", UUID.randomUUID().toString())
            .expiration(new Date(System.currentTimeMillis() + 60_000)).signWith(key).compact();
        assertThat(jwtService.isTokenValid(legacy)).isTrue();
        assertThat(jwtService.extractModules(legacy)).isEmpty();
    }
}
