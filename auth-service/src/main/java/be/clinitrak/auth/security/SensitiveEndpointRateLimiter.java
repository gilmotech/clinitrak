package be.clinitrak.auth.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Clock;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Limite le débit des endpoints publics ou internes sensibles : {@code /internal/**} (jeton de service),
 * acceptation d'invitation et rafraîchissement/connexion. Fenêtre fixe par adresse source et par groupe de chemins ;
 * dépassement : 429 ProblemDetail avec {@code Retry-After}.
 *
 * <p>État en mémoire, par instance : suffisant contre le martèlement d'un secret ou d'un jeton sur une instance
 * (la gateway applique un limiteur Redis global sur le trafic public). L'adresse vient de {@code X-Forwarded-For}
 * (premier saut) si présente, sinon de l'adresse distante : ne pas s'y fier seule contre un attaquant déterminé.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class SensitiveEndpointRateLimiter extends OncePerRequestFilter {

    private static final long CLEANUP_EVERY_MS = 60_000;

    private record Window(long startMs, int count) {
    }

    private final Map<String, Window> windows = new ConcurrentHashMap<>();
    private final boolean enabled;
    private final int maxRequests;
    private final long windowMs;
    private final Clock clock;
    private volatile long lastCleanup;

    /**
     * @param enabled       active le limiteur
     * @param maxRequests   requêtes autorisées par fenêtre, adresse et groupe
     * @param windowSeconds durée de la fenêtre
     */
    @org.springframework.beans.factory.annotation.Autowired
    public SensitiveEndpointRateLimiter(
        @Value("${clinitrak.security.rate-limit.enabled:true}") boolean enabled,
        @Value("${clinitrak.security.rate-limit.max-requests:30}") int maxRequests,
        @Value("${clinitrak.security.rate-limit.window-seconds:60}") int windowSeconds) {
        this(enabled, maxRequests, windowSeconds, Clock.systemUTC());
    }

    SensitiveEndpointRateLimiter(boolean enabled, int maxRequests, int windowSeconds, Clock clock) {
        this.enabled = enabled;
        this.maxRequests = maxRequests;
        this.windowMs = windowSeconds * 1000L;
        this.clock = clock;
        this.lastCleanup = clock.millis();
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !enabled || group(request.getRequestURI()) == null;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws ServletException, IOException {
        long now = clock.millis();
        cleanup(now);
        String key = group(request.getRequestURI()) + "|" + clientAddress(request);
        Window w = windows.compute(key, (k, old) ->
            old == null || now - old.startMs() >= windowMs ? new Window(now, 1) : new Window(old.startMs(), old.count() + 1));
        if (w.count() > maxRequests) {
            long retry = Math.max(1, (w.startMs() + windowMs - now + 999) / 1000);
            response.setStatus(429);
            response.setHeader("Retry-After", String.valueOf(retry));
            response.setContentType("application/problem+json");
            response.getWriter().write("{\"type\":\"about:blank\",\"title\":\"Trop de requêtes\",\"status\":429,"
                + "\"detail\":\"Trop de requêtes, réessayez plus tard.\"}");
            return;
        }
        chain.doFilter(request, response);
    }

    /** @return le groupe limité, ou null si le chemin n'est pas concerné */
    private static String group(String uri) {
        if (uri.startsWith("/internal/")) {
            return "internal";
        }
        if (uri.equals("/api/v1/auth/invitations/accept")) {
            return "invitation";
        }
        if (uri.equals("/api/v1/auth/login") || uri.equals("/api/v1/auth/refresh")) {
            return "auth";
        }
        return null;
    }

    private static String clientAddress(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }

    private void cleanup(long now) {
        if (now - lastCleanup < CLEANUP_EVERY_MS) {
            return;
        }
        lastCleanup = now;
        for (Iterator<Map.Entry<String, Window>> it = windows.entrySet().iterator(); it.hasNext(); ) {
            if (now - it.next().getValue().startMs() >= windowMs) {
                it.remove();
            }
        }
    }
}
