package be.clinitrak.document.config;

import be.clinitrak.document.tenant.TenantContext;
import be.clinitrak.fields.FieldTenantResolver;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Branche le module partagé {@code custom-fields} : tenant courant. Les objets branchés (types, tables, rôles d'écriture)
 * sont déclarés dans {@code clinitrak.fields} ({@code application.yml}) ; aucun champ système pour ce service.
 */
@Configuration
public class CustomFieldsConfig {

    /** @return le tenant de la requête en cours */
    @Bean
    public FieldTenantResolver fieldTenantResolver() {
        return TenantContext::get;
    }
}
