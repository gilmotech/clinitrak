package be.clinitrak.gateway.filter;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DisplayName("Gateway — chemins ambigus et en-têtes d'identité forgés")
class GlobalJwtFilterPathTest {

    @Test
    @DisplayName("Les chemins ambigus sont détectés, les chemins normaux non")
    void suspiciousPaths() {
        for (String bad : new String[]{"/api/v1/ctc/./monitoring-visits", "/api/v1/ctc/../ethics/x", "//api/v1/ctc",
            "/api/v1/ctc//x", "/api/v1/ctc/x;jsessionid=1", "/api/v1/ctc/%2e%2e/x", "/api/v1/ctc%2Fmonitoring-visits", "/api/v1/a\\b"}) {
            assertThat(GlobalJwtFilter.isSuspiciousPath(bad)).as(bad).isTrue();
        }
        for (String ok : new String[]{"/api/v1/ctc/monitoring-visits/123", "/api/v1/studies/abc/patients", "/actuator/health",
            "/api/v1/documents/1.2/versions"}) {
            assertThat(GlobalJwtFilter.isSuspiciousPath(ok)).as(ok).isFalse();
        }
    }

    @Test
    @DisplayName("Un chemin ambigu est refusé en 400 avant tout traitement")
    void ambiguousPathRejected() {
        var exchange = MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/ctc/./monitoring-visits").build());
        GatewayFilterChain chain = mock(GatewayFilterChain.class);
        new GlobalJwtFilter().filter(exchange, chain).block();
        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    @DisplayName("Sur un chemin public, les en-têtes d'identité forgés par le client sont retirés")
    void publicPathStripsForgedIdentityHeaders() {
        var exchange = MockServerWebExchange.from(MockServerHttpRequest.post("/api/v1/auth/login")
            .header("X-User-Roles", "ROLE_SUPER_ADMIN").header("X-User-Id", "x").header("X-User-Modules", "CTC")
            .header("X-Tenant-ID", "saintluc").build());
        AtomicReference<ServerWebExchange> seen = new AtomicReference<>();
        GatewayFilterChain chain = mock(GatewayFilterChain.class);
        when(chain.filter(any())).thenAnswer(i -> {
            seen.set(i.getArgument(0));
            return Mono.empty();
        });

        new GlobalJwtFilter().filter(exchange, chain).block();

        var headers = seen.get().getRequest().getHeaders();
        assertThat(headers.containsHeader("X-User-Roles")).isFalse();
        assertThat(headers.containsHeader("X-User-Id")).isFalse();
        assertThat(headers.containsHeader("X-User-Modules")).isFalse();
        assertThat(headers.getFirst("X-Tenant-ID")).isEqualTo("saintluc");   // nécessaire au login
    }

    @Test
    @DisplayName("Portail externe : seuls les chemins des demandes sont ouverts aux jetons non internes")
    void externalPortalPaths() {
        for (String ok : new String[]{"/api/v1/exchange/requests", "/api/v1/exchange/requests/abc", "/api/v1/exchange/requests/abc/custom-values",
            "/api/v1/exchange/requests/custom-field-definitions", "/api/v1/exchange/destinations"}) {
            assertThat(GlobalJwtFilter.isExternalPortalPath(ok)).as(ok).isTrue();
        }
        for (String no : new String[]{"/api/v1/exchange/internal/requests", "/api/v1/exchange/admin/tenant-reattachment",
            "/api/v1/exchange/field-definitions", "/api/v1/exchange/custom-values/EXCHANGE_REQUEST/abc", "/api/v1/exchange/requestsX", "/api/v1/exchange/destinations/x", "/api/v1/exchange/admin/destinations",
            "/api/v1/ctc/requests", "/api/v1/studies"}) {
            assertThat(GlobalJwtFilter.isExternalPortalPath(no)).as(no).isFalse();
        }
    }

    @Test
    @DisplayName("Un jeton non interne est transmis sans identité sur les demandes du portail, refusé en 401 ailleurs")
    void foreignTokenOnlyPassesOnPortalPaths() {
        var filter = new GlobalJwtFilter();
        org.springframework.test.util.ReflectionTestUtils.setField(filter, "jwtSecret", "test-secret-test-secret-test-secret-test-secret-123456");
        org.springframework.test.util.ReflectionTestUtils.setField(filter, "jwtPublicKey", "");

        var portal = MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/exchange/requests/abc/custom-values")
            .header("Authorization", "Bearer not-an-internal-token").header("X-User-Roles", "ROLE_SUPER_ADMIN").header("X-User-Id", "x")
            .header("X-Tenant-ID", "saintluc").build());
        AtomicReference<ServerWebExchange> seen = new AtomicReference<>();
        GatewayFilterChain chain = mock(GatewayFilterChain.class);
        when(chain.filter(any())).thenAnswer(inv -> { seen.set(inv.getArgument(0)); return Mono.empty(); });
        filter.filter(portal, chain).block();
        assertThat(seen.get()).isNotNull();
        assertThat(seen.get().getRequest().getHeaders().getFirst("X-User-Roles")).isNull();
        assertThat(seen.get().getRequest().getHeaders().getFirst("X-User-Id")).isNull();
        assertThat(seen.get().getRequest().getHeaders().getFirst("X-Tenant-ID")).isEqualTo("saintluc");

        for (String internal : new String[]{"/api/v1/exchange/internal/requests", "/api/v1/exchange/custom-values/EXCHANGE_REQUEST/abc", "/api/v1/studies"}) {
            var denied = MockServerWebExchange.from(MockServerHttpRequest.get(internal).header("Authorization", "Bearer not-an-internal-token").build());
            filter.filter(denied, mock(GatewayFilterChain.class)).block();
            assertThat(denied.getResponse().getStatusCode()).as(internal).isEqualTo(HttpStatus.UNAUTHORIZED);
        }
    }
}
