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
}
