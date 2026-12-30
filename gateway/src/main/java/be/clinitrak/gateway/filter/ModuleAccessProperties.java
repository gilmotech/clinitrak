package be.clinitrak.gateway.filter;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.util.List;

/**
 * Règles de contrôle d'accès aux modules vendables (préfixe {@code clinitrak.gateway.modules}).
 *
 * <p>Les règles sont évaluées dans l'ordre : la première dont le motif correspond au chemin s'applique
 * (placer les motifs précis avant les motifs larges). Un chemin sans règle appartient au socle (toujours
 * accessible) : toute nouvelle route vendable doit donc recevoir une règle.
 *
 * @param enabled interrupteur global du contrôle
 * @param rules   règles motif → module
 */
@ConfigurationProperties(prefix = "clinitrak.gateway.modules")
public record ModuleAccessProperties(
    @DefaultValue("true") boolean enabled,
    @DefaultValue List<Rule> rules
) {

    /**
     * Une règle d'accès.
     *
     * @param pattern  motif de chemin (syntaxe PathPattern, ex : {@code /api/v1/studies/*}{@code /patients/**})
     * @param module   code du module exigé dans la claim JWT {@code modules}
     * @param enforced {@code false} = règle documentée mais non appliquée (module sans claim pour l'instant)
     * @param writeOnly {@code true} = la règle ne s'applique qu'aux écritures (POST/PUT/PATCH/DELETE) ; les lectures
     *                  passent à la règle suivante (ex. option payante qui ne bloque pas la lecture existante)
     */
    public record Rule(String pattern, String module, @DefaultValue("true") boolean enforced,
                       @DefaultValue("false") boolean writeOnly) {
    }
}
