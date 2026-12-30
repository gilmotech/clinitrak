package be.clinitrak.exchange.module;

import be.clinitrak.exchange.security.JwtService;
import be.clinitrak.exchange.tenant.TenantResolver;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.annotation.Order;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * Refuse (403) tout appel au portail d'échanges d'un tenant qui n'a pas le module {@code EXCHANGE}.
 *
 * <p>Le tenant est déterminé ainsi : jeton interne valide (claim {@code modules}) ; sinon en-tête
 * {@code X-Tenant-ID} ou sous-domaine, interrogés dans l'annuaire d'auth-service. Inscription, connexion et
 * pages publiques ({@code /auth/}, {@code /public/}) ne sont pas liées à un tenant et restent ouvertes.
 * Si le droit ne peut pas être vérifié (tenant inconnu, annuaire indisponible), l'accès est refusé.
 */
@Slf4j
@Component
@Order(0)
@RequiredArgsConstructor
public class ExchangeModuleFilter extends OncePerRequestFilter {

    /** Code du module dans le catalogue. */
    public static final String MODULE = "EXCHANGE";

    private static final String PREFIX = "/api/v1/exchange/";
    private static final String TENANT_HEADER = "X-Tenant-ID";

    private final JwtService jwtService;
    private final TenantModuleDirectory directory;
    private final TenantResolver tenantResolver;

    @Value("${clinitrak.module-guard.enabled:true}")
    private boolean enabled;

    @Override
    protected boolean shouldNotFilter(@NonNull HttpServletRequest request) {
        String path = request.getRequestURI();
        return !enabled || !path.startsWith(PREFIX)
            || path.startsWith(PREFIX + "auth/") || path.startsWith(PREFIX + "public/");
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response,
                                    @NonNull FilterChain chain) throws ServletException, IOException {
        List<String> modules;
        try {
            modules = resolveModules(request);
        } catch (IllegalStateException e) {
            log.error("Contrôle du module EXCHANGE impossible : {}", e.getMessage());
            reject(response, 503, "module-check-unavailable", "Vérification des droits indisponible");
            return;
        }
        if (modules == null) {
            reject(response, 400, "tenant-unresolved", "Tenant non identifié (en-tête X-Tenant-ID requis)");
            return;
        }
        if (!modules.contains(MODULE)) {
            reject(response, 403, "module-not-licensed", "Le module " + MODULE + " n'est pas activé pour cet établissement");
            return;
        }
        chain.doFilter(request, response);
    }

    /** @return modules du tenant de la requête, ou null si le tenant n'est pas identifiable */
    private List<String> resolveModules(HttpServletRequest request) {
        String auth = request.getHeader("Authorization");
        if (StringUtils.hasText(auth) && auth.startsWith("Bearer ")) {
            String jwt = auth.substring(7);
            if (jwtService.isTokenValid(jwt)) {
                return jwtService.extractModules(jwt);   // jeton interne : droits portés par la claim
            }
        }
        String tenant = request.getHeader(TENANT_HEADER);
        if (!StringUtils.hasText(tenant)) {
            tenant = tenantResolver.resolveFromHost(request.getServerName());
        }
        return StringUtils.hasText(tenant) ? directory.modulesOf(tenant.trim()) : null;
    }

    private static void reject(HttpServletResponse response, int status, String type, String detail) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write("{\"type\":\"https://clinitrak.be/problems/" + type + "\",\"status\":" + status
            + ",\"detail\":\"" + detail + "\",\"module\":\"" + MODULE + "\"}");
    }
}
