package be.clinitrak.gateway.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.InputStream;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;

/**
 * Garde-fou : avec Spring Cloud Gateway 5, les routes doivent être sous {@code spring.cloud.gateway.server.webflux}.
 * L'ancien préfixe {@code spring.cloud.gateway.routes} est ignoré sans erreur : la passerelle démarre alors sans aucune
 * route et répond 404 à tout (constaté au premier démarrage réel).
 */
class GatewayRoutesConfigTest {

    @SuppressWarnings("unchecked")
    @Test
    @DisplayName("Les routes sont déclarées sous spring.cloud.gateway.server.webflux")
    void routesUnderServerWebflux() throws Exception {
        try (InputStream in = getClass().getResourceAsStream("/application.yml")) {
            Map<String, Object> root = new Yaml().load(in);
            Map<String, Object> gateway = (Map<String, Object>) ((Map<String, Object>)
                ((Map<String, Object>) root.get("spring")).get("cloud")).get("gateway");
            assertThat(gateway).doesNotContainKey("routes");
            Map<String, Object> webflux = (Map<String, Object>) ((Map<String, Object>) gateway.get("server")).get("webflux");
            assertThat((List<Object>) webflux.get("routes")).isNotEmpty();
        }
    }
}
