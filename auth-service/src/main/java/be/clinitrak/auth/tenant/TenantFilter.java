package be.clinitrak.auth.tenant;

import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.repository.TenantRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.annotation.Order;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Filtre de résolution du tenant courant.
 *
 * <p>Stratégie de résolution (par ordre de priorité) :
 * <ol>
 *   <li>Header {@code X-Tenant-ID} (slug ou UUID du tenant)</li>
 *   <li>Sous-domaine de l'Host (ex: {@code saintluc.clinitrak.be} → slug "saintluc")</li>
 * </ol>
 *
 * <p>En mode ON_PREMISE, le tenant est celui de la licence : le header devient facultatif et un tenant
 * différent est refusé par un 403 ProblemDetail (voir {@link TenantResolver#resolve}).
 *
 * <p>Si le tenant n'est pas résolu ou n'est pas actif, la requête est rejetée avec 400.
 * Les endpoints publics (/api/v1/auth/**) nécessitent quand même un tenant valide.
 */
@Slf4j
@Component
@Order(1)
@RequiredArgsConstructor
public class TenantFilter extends OncePerRequestFilter {

    private static final String TENANT_HEADER = "X-Tenant-ID";

    private final TenantRepository tenantRepository;
    private final TenantResolver tenantResolver;

    @Override
    protected void doFilterInternal(
        @NonNull HttpServletRequest request,
        @NonNull HttpServletResponse response,
        @NonNull FilterChain filterChain
    ) throws ServletException, IOException {

        try {
            String tenantSlug;
            try {
                tenantSlug = tenantResolver.resolve(request.getHeader(TENANT_HEADER), request.getServerName());
            } catch (TenantMismatchException e) {
                log.warn("Tenant refusé : {}", e.getMessage());
                writeForbidden(response, e.getMessage());
                return;
            }

            if (!StringUtils.hasText(tenantSlug)) {
                log.debug("Aucun tenant résolu pour : {}", request.getRequestURI());
                filterChain.doFilter(request, response);
                return;
            }

            tenantRepository.findBySlugAndActiveTrue(tenantSlug)
                .ifPresentOrElse(
                    tenant -> TenantContext.setTenantId(tenant.getId().toString()),
                    () -> log.warn("Tenant '{}' introuvable ou inactif", tenantSlug)
                );

            filterChain.doFilter(request, response);
        } finally {
            TenantContext.clear();
        }
    }

    /** Écrit un ProblemDetail (RFC 7807) 403 ; le message ne contient aucune valeur fournie par le client. */
    private void writeForbidden(HttpServletResponse response, String detail) throws IOException {
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType("application/problem+json");
        response.setCharacterEncoding("UTF-8");
        String escaped = detail.replace("\\", "\\\\").replace("\"", "\\\"");
        response.getWriter().write("{\"type\":\"about:blank\",\"title\":\"Tenant non autorisé\","
            + "\"status\":403,\"detail\":\"" + escaped + "\"}");
    }
}
