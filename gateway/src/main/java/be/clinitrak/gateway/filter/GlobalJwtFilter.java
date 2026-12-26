package be.clinitrak.gateway.filter;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.JwtParser;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.util.List;
import java.util.Set;

/**
 * Filtre JWT global du gateway CliniTrak.
 * Intercepte toutes les requêtes, laisse passer les endpoints publics,
 * et valide le Bearer token JWT pour les endpoints protégés.
 * En cas de succès, propage les claims JWT en headers pour les services aval.
 */
@Slf4j
@Component
public class GlobalJwtFilter implements GlobalFilter, Ordered {

    @Value("${clinitrak.jwt.secret:}")
    private String jwtSecret;

    /** Clé publique Ed25519 (X.509 DER Base64) ; si non vide, seule la signature EdDSA est acceptée. */
    @Value("${clinitrak.jwt.public-key:}")
    private String jwtPublicKey;

    private volatile JwtParser parser;

    /** Valide la configuration JWT au démarrage (clé publique illisible => IllegalStateException). */
    @jakarta.annotation.PostConstruct
    void init() {
        parser();
    }

    private JwtParser parser() {
        JwtParser p = parser;
        if (p == null) {
            p = JwtVerifierFactory.parser(jwtSecret, jwtPublicKey);
            parser = p;
        }
        return p;
    }

    /**
     * Chemins publics ne nécessitant pas de validation JWT.
     * Ces paths sont vérifiés par préfixe.
     */
    private static final Set<String> PUBLIC_PATH_PREFIXES = Set.of(
            "/api/v1/auth/",
            "/api/v1/exchange/auth/",
            "/api/v1/exchange/register",
            "/api/v1/exchange/verify",
            "/swagger-ui",
            "/api-docs",
            "/actuator/health",
            "/actuator/info"
    );

    /**
     * Priorité du filtre (le plus bas = exécuté en premier parmi les GlobalFilter).
     */
    @Override
    public int getOrder() {
        return -100;
    }

    /**
     * Intercepte chaque requête :
     * 1. Laisse passer les paths publics sans vérification.
     * 2. Pour les autres : vérifie la présence et la validité du JWT Bearer.
     * 3. En cas de succès : propage les claims dans les headers X-User-*.
     * 4. En cas d'échec : retourne 401 Unauthorized.
     *
     * @param exchange échange HTTP courant
     * @param chain    chaîne de filtres suivante
     * @return Mono indiquant la fin du traitement
     */
    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        String path = exchange.getRequest().getPath().value();

        // Chemin ambigu (., .., //, ;, %2e, %2f) : les services le normalisent autrement que le gateway, ce qui
        // permettrait de contourner les règles de modules (ex. /api/v1/ctc/./monitoring-visits). Refusé net.
        if (isSuspiciousPath(exchange.getRequest().getURI().getRawPath())) {
            log.warn("Chemin ambigu refusé : {}", path);
            exchange.getResponse().setStatusCode(HttpStatus.BAD_REQUEST);
            return exchange.getResponse().setComplete();
        }

        // Laisser passer les endpoints publics (en retirant les en-têtes d'identité qu'un client aurait forgés)
        if (isPublicPath(path)) {
            log.debug("Path public, pas de validation JWT : {}", path);
            return chain.filter(exchange.mutate().request(r -> r.headers(h -> {
                h.remove("X-User-Email");
                h.remove("X-User-Id");
                h.remove("X-User-Roles");
                h.remove("X-User-Modules");
            })).build());
        }

        // Vérifier le header Authorization
        String authHeader = exchange.getRequest().getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            log.warn("Requête sans token JWT vers : {}", path);
            return unauthorized(exchange, "Token JWT manquant");
        }

        String token = authHeader.substring(7);

        try {
            Claims claims = parser()
                    .parseSignedClaims(token)
                    .getPayload();

            // Extraire les claims
            String email = claims.getSubject();
            String userId = claims.get("userId", String.class);
            String tenantId = claims.get("tenantId", String.class);
            List<?> roles = claims.get("roles", List.class);
            String rolesStr = roles != null ? String.join(",", roles.stream()
                    .map(Object::toString).toList()) : "";

            // Modules vendables actifs du tenant (claim absente = aucun module)
            List<?> modulesClaim = claims.get("modules", List.class);
            Set<String> modules = modulesClaim != null
                    ? modulesClaim.stream().map(Object::toString).collect(java.util.stream.Collectors.toUnmodifiableSet())
                    : Set.of();
            exchange.getAttributes().put(ModuleAccessFilter.MODULES_ATTRIBUTE, modules);
            // Licence en lecture seule (installation locale) : les écritures seront refusées par ModuleAccessFilter
            exchange.getAttributes().put(ModuleAccessFilter.READ_ONLY_ATTRIBUTE,
                    Boolean.TRUE.equals(claims.get("readOnly", Boolean.class)));
            String modulesStr = String.join(",", modules.stream().sorted().toList());

            // Propager les claims dans les headers vers les services aval
            ServerWebExchange mutatedExchange = exchange.mutate()
                    .request(r -> r.headers(headers -> {
                        headers.set("X-User-Email", email != null ? email : "");
                        headers.set("X-User-Id", userId != null ? userId : "");
                        headers.set("X-User-Roles", rolesStr);
                        headers.set("X-Tenant-ID", tenantId != null ? tenantId : "");
                        headers.set("X-User-Modules", modulesStr);
                    }))
                    .build();

            log.debug("JWT validé pour {} ({}) → {}", email, tenantId, path);
            return chain.filter(mutatedExchange);

        } catch (JwtException ex) {
            // Portail externe (ADR-002) : le jeton d'un utilisateur externe est signé avec une autre clé et n'est pas valide ici.
            // Sur les seuls chemins réservés aux externes, la requête est transmise SANS identité propagée ; exchange-service
            // valide lui-même le jeton externe (ExchangeJwtFilter) et refuse toute requête non authentifiée.
            if (isExternalPortalPath(path)) {
                log.debug("Jeton non interne sur un chemin du portail externe, validation déléguée à exchange-service : {}", path);
                return chain.filter(withoutIdentityHeaders(exchange));
            }
            log.warn("JWT invalide pour le path {} : {}", path, ex.getMessage());
            return unauthorized(exchange, "Token JWT invalide ou expiré");
        } catch (Exception ex) {
            log.error("Erreur inattendue lors de la validation JWT pour {} : {}", path, ex.getMessage());
            return unauthorized(exchange, "Erreur de validation du token");
        }
    }

    /**
     * Retourne une réponse 401 Unauthorized avec un message JSON RFC 7807.
     *
     * @param exchange échange HTTP courant
     * @param message  message d'erreur à inclure dans la réponse
     * @return Mono complété après l'écriture de la réponse
     */
    private Mono<Void> unauthorized(ServerWebExchange exchange, String message) {
        exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
        exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);

        String body = String.format(
                "{\"type\":\"https://clinitrak.be/errors/unauthorized\"," +
                "\"title\":\"Non autorisé\"," +
                "\"status\":401," +
                "\"detail\":\"%s\"}", message);

        byte[] bytes = body.getBytes();
        org.springframework.core.io.buffer.DataBuffer buffer =
                exchange.getResponse().bufferFactory().wrap(bytes);
        return exchange.getResponse().writeWith(Mono.just(buffer));
    }

    /**
     * Détermine si un chemin est public (ne requiert pas de JWT).
     *
     * @param path chemin de la requête
     * @return {@code true} si le chemin est public
     */
    /**
     * Vrai si le chemin brut contient une séquence que le gateway et les services interpréteraient différemment :
     * {@code //}, segment {@code .} ou {@code ..}, {@code ;}, antislash, {@code %2e}, {@code %2f}, {@code %5c}, {@code %00}.
     *
     * @param rawPath chemin non décodé de la requête
     * @return vrai si le chemin est ambigu
     */
    static boolean isSuspiciousPath(String rawPath) {
        if (rawPath == null) {
            return false;
        }
        String lower = rawPath.toLowerCase(java.util.Locale.ROOT);
        if (lower.contains("//") || lower.contains(";") || lower.contains("\\")
                || lower.contains("%2e") || lower.contains("%2f") || lower.contains("%5c") || lower.contains("%00")) {
            return true;
        }
        for (String segment : lower.split("/")) {
            if (segment.equals(".") || segment.equals("..")) {
                return true;
            }
        }
        return false;
    }

    /**
     * Chemins que les utilisateurs externes (jeton distinct, ADR-002) appellent : les demandes du portail et la liste des destinations ({@code /destinations}).
     * Les chemins internes d'exchange ({@code /internal}, {@code /admin}, {@code /field-definitions},
     * {@code /custom-values}) exigent toujours un jeton interne valide.
     *
     * @param path chemin de la requête
     * @return vrai si le chemin est réservé aux demandes du portail externe
     */
    static boolean isExternalPortalPath(String path) {
        return path != null && (path.equals("/api/v1/exchange/requests") || path.startsWith("/api/v1/exchange/requests/")
            || path.equals("/api/v1/exchange/destinations"));
    }

    /**
     * Retire les en-têtes d'identité que le gateway propage (et qu'un client pourrait forger).
     *
     * @param exchange échange courant
     * @return échange dont la requête n'a plus d'en-têtes {@code X-User-*}
     */
    private static ServerWebExchange withoutIdentityHeaders(ServerWebExchange exchange) {
        return exchange.mutate().request(r -> r.headers(h -> {
            h.remove("X-User-Email");
            h.remove("X-User-Id");
            h.remove("X-User-Roles");
            h.remove("X-User-Modules");
        })).build();
    }

    private boolean isPublicPath(String path) {
        return PUBLIC_PATH_PREFIXES.stream().anyMatch(path::startsWith)
                || path.equals("/api/v1/auth/login")
                || path.equals("/api/v1/auth/refresh")
                || path.equals("/api/v1/auth/register");
    }
}
