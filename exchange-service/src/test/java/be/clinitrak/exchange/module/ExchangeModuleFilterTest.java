package be.clinitrak.exchange.module;

import be.clinitrak.exchange.security.JwtService;
import be.clinitrak.exchange.tenant.TenantResolver;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DisplayName("Module EXCHANGE — contrôle d'accès du portail")
class ExchangeModuleFilterTest {

    static final String SECRET = "TW91dmlzLXRlc3QtY2xpbml0cmFrLXNlY3JldC1rZXktbXVzdC1iZS1hdC1sZWFzdC0zMi1ieXRlcw==";

    TenantModuleDirectory directory = mock(TenantModuleDirectory.class);
    FilterChain chain = mock(FilterChain.class);
    ExchangeModuleFilter filter;

    @BeforeEach
    void setUp() {
        filter = new ExchangeModuleFilter(new JwtService(SECRET), directory, new TenantResolver("clinitrak.be"));
        ReflectionTestUtils.setField(filter, "enabled", true);
    }

    private MockHttpServletResponse call(MockHttpServletRequest req) throws Exception {
        MockHttpServletResponse res = new MockHttpServletResponse();
        filter.doFilter(req, res, chain);
        return res;
    }

    private MockHttpServletRequest get(String path) {
        MockHttpServletRequest r = new MockHttpServletRequest("GET", path);
        r.setServerName("localhost");
        return r;
    }

    private String internalToken(List<String> modules) {
        var b = Jwts.builder().subject("u@h.be").claim("tenantId", "t").expiration(new Date(System.currentTimeMillis() + 60000));
        if (modules != null) b.claim("modules", modules);
        return b.signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(SECRET))).compact();
    }

    @Test
    @DisplayName("externe : tenant avec EXCHANGE passe, sans EXCHANGE refusé 403")
    void externalByHeader() throws Exception {
        when(directory.modulesOf("saintluc")).thenReturn(List.of("CTC", "EXCHANGE"));
        when(directory.modulesOf("ethique-seul")).thenReturn(List.of("ETHICS"));

        var ok = get("/api/v1/exchange/requests");
        ok.addHeader("X-Tenant-ID", "saintluc");
        assertThat(call(ok).getStatus()).isEqualTo(200);
        verify(chain).doFilter(any(), any());

        var ko = get("/api/v1/exchange/requests");
        ko.addHeader("X-Tenant-ID", "ethique-seul");
        var res = call(ko);
        assertThat(res.getStatus()).isEqualTo(403);
        assertThat(res.getContentAsString()).contains("module-not-licensed");
    }

    @Test
    @DisplayName("interne : la claim modules du jeton décide, sans interroger l'annuaire")
    void internalClaim() throws Exception {
        var ok = get("/api/v1/exchange/internal/requests");
        ok.addHeader("Authorization", "Bearer " + internalToken(List.of("EXCHANGE")));
        assertThat(call(ok).getStatus()).isEqualTo(200);

        var ko = get("/api/v1/exchange/internal/requests");
        ko.addHeader("Authorization", "Bearer " + internalToken(null));   // claim absente = aucun droit
        assertThat(call(ko).getStatus()).isEqualTo(403);
        verify(directory, never()).modulesOf(any());
    }

    @Test
    @DisplayName("tenant inconnu ou non fourni : refusé ; annuaire indisponible : 503 (fail closed)")
    void failClosed() throws Exception {
        when(directory.modulesOf("inconnu")).thenReturn(List.of());
        var unknown = get("/api/v1/exchange/requests");
        unknown.addHeader("X-Tenant-ID", "inconnu");
        assertThat(call(unknown).getStatus()).isEqualTo(403);

        assertThat(call(get("/api/v1/exchange/requests")).getStatus()).isEqualTo(400);

        when(directory.modulesOf("saintluc")).thenThrow(new IllegalStateException("down"));
        var down = get("/api/v1/exchange/requests");
        down.addHeader("X-Tenant-ID", "saintluc");
        assertThat(call(down).getStatus()).isEqualTo(503);
    }

    @Test
    @DisplayName("inscription, connexion, pages publiques et autres chemins : non concernés")
    void exempt() throws Exception {
        assertThat(call(get("/api/v1/exchange/auth/login")).getStatus()).isEqualTo(200);
        assertThat(call(get("/api/v1/exchange/public/info")).getStatus()).isEqualTo(200);
        assertThat(call(get("/actuator/health")).getStatus()).isEqualTo(200);
        verify(directory, never()).modulesOf(any());
    }
}
