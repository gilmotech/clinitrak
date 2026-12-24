package be.clinitrak.auth.security;

import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

class SensitiveEndpointRateLimiterTest {

    private MockHttpServletResponse call(SensitiveEndpointRateLimiter f, String uri, String ip, FilterChain chain)
        throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", uri);
        req.setRequestURI(uri);
        req.setRemoteAddr(ip);
        MockHttpServletResponse res = new MockHttpServletResponse();
        f.doFilter(req, res, chain);
        return res;
    }

    @Test
    void blocksAfterLimitPerAddressAndGroupThenReopens() throws Exception {
        long[] now = {1_000_000L};
        Clock clock = new Clock() {
            public java.time.ZoneId getZone() { return ZoneOffset.UTC; }
            public Clock withZone(java.time.ZoneId z) { return this; }
            public Instant instant() { return Instant.ofEpochMilli(now[0]); }
        };
        var filter = new SensitiveEndpointRateLimiter(true, 3, 60, clock);
        FilterChain chain = mock(FilterChain.class);

        for (int i = 0; i < 3; i++) {
            assertThat(call(filter, "/internal/v1/service-token", "10.0.0.1", chain).getStatus()).isEqualTo(200);
        }
        MockHttpServletResponse blocked = call(filter, "/internal/v1/service-token", "10.0.0.1", chain);
        assertThat(blocked.getStatus()).isEqualTo(429);
        assertThat(blocked.getHeader("Retry-After")).isNotNull();
        assertThat(blocked.getContentAsString()).doesNotContain("10.0.0.1");

        // autre adresse, autre groupe : non touchés
        assertThat(call(filter, "/internal/v1/service-token", "10.0.0.2", chain).getStatus()).isEqualTo(200);
        assertThat(call(filter, "/api/v1/auth/invitations/accept", "10.0.0.1", chain).getStatus()).isEqualTo(200);

        now[0] += 61_000;
        assertThat(call(filter, "/internal/v1/service-token", "10.0.0.1", chain).getStatus()).isEqualTo(200);
        verify(chain, times(3 + 1 + 1 + 1)).doFilter(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any());
    }

    @Test
    void unrelatedPathsAndDisabledAreNotLimited() throws Exception {
        FilterChain chain = mock(FilterChain.class);
        var filter = new SensitiveEndpointRateLimiter(true, 1, 60, Clock.systemUTC());
        for (int i = 0; i < 5; i++) {
            assertThat(call(filter, "/api/v1/tenants", "10.0.0.1", chain).getStatus()).isEqualTo(200);
        }
        var off = new SensitiveEndpointRateLimiter(false, 1, 60, Clock.systemUTC());
        for (int i = 0; i < 5; i++) {
            assertThat(call(off, "/internal/v1/service-token", "10.0.0.1", chain).getStatus()).isEqualTo(200);
        }
    }

    @Test
    void usesForwardedAddressWhenPresent() throws Exception {
        FilterChain chain = mock(FilterChain.class);
        var filter = new SensitiveEndpointRateLimiter(true, 1, 60, Clock.systemUTC());
        MockHttpServletRequest a = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        a.setRequestURI("/api/v1/auth/login");
        a.addHeader("X-Forwarded-For", "1.1.1.1, 9.9.9.9");
        a.setRemoteAddr("172.18.0.2");
        filter.doFilter(a, new MockHttpServletResponse(), chain);
        MockHttpServletRequest b = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        b.setRequestURI("/api/v1/auth/login");
        b.addHeader("X-Forwarded-For", "2.2.2.2");
        b.setRemoteAddr("172.18.0.2");
        MockHttpServletResponse res = new MockHttpServletResponse();
        filter.doFilter(b, res, chain);
        assertThat(res.getStatus()).isEqualTo(200);
    }
}
