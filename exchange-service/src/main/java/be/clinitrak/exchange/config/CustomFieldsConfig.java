package be.clinitrak.exchange.config;

import be.clinitrak.exchange.tenant.TenantContext;
import be.clinitrak.fields.FieldTenantResolver;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Branche le module partagé {@code custom-fields} : tenant courant. Aucun champ système (les demandes d'échange n'ont
 * pas de champ natif à régler).
 *
 * <p>Ce résolveur sert aux appels <b>internes</b> (JWT interne : UUID du tenant). Le portail externe n'a pas de tenant
 * dans son jeton (ADR-002) et n'utilise pas ce résolveur : {@code ExchangeRequestFields} résout le tenant explicitement.
 */
@Configuration
public class CustomFieldsConfig {

    /** @return le tenant de la requête en cours */
    @Bean
    public FieldTenantResolver fieldTenantResolver() {
        return TenantContext::getTenantId;
    }
}
