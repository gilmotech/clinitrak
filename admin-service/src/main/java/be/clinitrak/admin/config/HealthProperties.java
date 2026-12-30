package be.clinitrak.admin.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Services dont la santé est contrôlée : nom → URL de base (le contrôle appelle {@code /actuator/health}).
 * Configuré sous {@code clinitrak.health.services}.
 */
@Component
@ConfigurationProperties(prefix = "clinitrak.health")
public class HealthProperties {

    private Map<String, String> services = new LinkedHashMap<>();

    /**
     * @return nom du service → URL de base
     */
    public Map<String, String> getServices() {
        return services;
    }

    /**
     * @param services nom du service → URL de base
     */
    public void setServices(Map<String, String> services) {
        this.services = services;
    }
}
