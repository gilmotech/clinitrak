package be.clinitrak.exchange.exception;

import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.MalformedJwtException;
import io.jsonwebtoken.security.SignatureException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.ServletWebRequest;

import static org.assertj.core.api.Assertions.assertThat;

/** Un jeton invalide, expiré ou signé avec une autre clé donne 401 (ProblemDetail), jamais 500, sans écho du jeton. */
@DisplayName("GlobalExceptionHandler — jetons invalides")
class InvalidJwtHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    @DisplayName("signature différente, jeton malformé ou expiré : 401 sans détail de la bibliothèque")
    void invalidTokensAre401() {
        for (io.jsonwebtoken.JwtException e : new io.jsonwebtoken.JwtException[]{
            new SignatureException("JWT signature does not match locally computed signature secret-abc"),
            new MalformedJwtException("bad eyJhbGciOi"),
            new ExpiredJwtException(null, null, "expired")}) {
            var response = handler.handleInvalidJwt(e, new ServletWebRequest(new MockHttpServletRequest()));
            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
            ProblemDetail body = response.getBody();
            assertThat(body.getStatus()).isEqualTo(401);
            assertThat(body.getDetail()).doesNotContain("secret", "eyJ", "signature");
        }
    }
}
