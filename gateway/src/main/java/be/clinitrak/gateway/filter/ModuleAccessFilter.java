package be.clinitrak.gateway.filter;

import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;

/**
 * Filtre global de contrôle des modules vendables.
 *
 * <p>S'exécute après {@link GlobalJwtFilter} : il lit la liste des modules actifs du tenant que ce dernier
 * a extraite de la claim JWT {@code modules} (attribut {@link #MODULES_ATTRIBUTE}). Si la route correspond à
 * une règle et que le module n'y figure pas, la requête est refusée en 403 (RFC 7807). Une claim absente
 * (ancien token) équivaut à aucun module.
 *
 * <p>Les requêtes sans JWT validé (chemins publics) et les chemins sans règle (socle) passent.
 */
@Slf4j
@Component
@EnableConfigurationProperties(ModuleAccessProperties.class)
public class ModuleAccessFilter implements GlobalFilter, Ordered {

    /** Attribut d'échange : {@code Set<String>} des modules actifs, posé par {@link GlobalJwtFilter}. */
    public static final String MODULES_ATTRIBUTE = "clinitrak.modules";

    private final boolean enabled;
    private final List<CompiledRule> rules;

    /**
     * @param properties règles de configuration
     */
    public ModuleAccessFilter(ModuleAccessProperties properties) {
        PathPatternParser parser = new PathPatternParser();
        this.enabled = properties.enabled();
        this.rules = properties.rules().stream()
            .map(r -> new CompiledRule(parser.parse(r.pattern()), r.module(), r.enforced()))
            .toList();
    }

    /** Juste après le filtre JWT (-100). */
    @Override
    public int getOrder() {
        return -95;
    }

    /**
     * Vérifie le droit du tenant sur le module associé à la route.
     *
     * @param exchange échange courant
     * @param chain    chaîne suivante
     * @return Mono terminé après passage ou refus 403
     */
    @Override
    @SuppressWarnings("unchecked")
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        Object attr = exchange.getAttribute(MODULES_ATTRIBUTE);
        if (!enabled || attr == null) {
            return chain.filter(exchange);
        }
        var path = exchange.getRequest().getPath().pathWithinApplication();
        for (CompiledRule rule : rules) {
            if (rule.pattern().matches(path)) {
                if (rule.enforced() && !((Set<String>) attr).contains(rule.module())) {
                    log.warn("Module {} non souscrit : accès refusé à {}", rule.module(), path.value());
                    return forbidden(exchange, rule.module());
                }
                break;
            }
        }
        return chain.filter(exchange);
    }

    private Mono<Void> forbidden(ServerWebExchange exchange, String module) {
        exchange.getResponse().setStatusCode(HttpStatus.FORBIDDEN);
        exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String body = "{\"type\":\"https://clinitrak.be/problems/module-not-licensed\","
            + "\"title\":\"Module non souscrit\",\"status\":403,"
            + "\"detail\":\"Le module " + module + " n'est pas activé pour votre établissement\","
            + "\"module\":\"" + module + "\"}";
        DataBuffer buffer = exchange.getResponse().bufferFactory().wrap(body.getBytes(StandardCharsets.UTF_8));
        return exchange.getResponse().writeWith(Mono.just(buffer));
    }

    private record CompiledRule(PathPattern pattern, String module, boolean enforced) {
    }
}
