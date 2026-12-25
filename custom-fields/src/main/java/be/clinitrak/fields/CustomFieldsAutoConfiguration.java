package be.clinitrak.fields;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.ObjectMapper;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import javax.sql.DataSource;

/**
 * Active les champs configurables dans un service qui fournit un {@link FieldTenantResolver}.
 * Types d'objet : {@code clinitrak.fields.object-types} (liste séparée par des virgules) ; champs système :
 * beans {@link FieldDefinitionService.SystemField}.
 */
// Doit être évaluée APRÈS l'auto-configuration du DataSource : sinon @ConditionalOnBean(DataSource) est faux
// (le DataSource n'est pas encore défini) et aucun bean n'est créé (« CustomFields introuvable » au démarrage).
@AutoConfiguration(afterName = {"org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration",
    "org.springframework.boot.jdbc.autoconfigure.JdbcClientAutoConfiguration"})
@ConditionalOnBean({FieldTenantResolver.class, DataSource.class})
@EnableConfigurationProperties(CustomValuesProperties.class)
@Import({FieldDefinitionController.class, CustomValuesController.class})
public class CustomFieldsAutoConfiguration {

    /** @return persistance JDBC des définitions */
    @Bean
    @ConditionalOnMissingBean
    public FieldDefinitionRepository fieldDefinitionRepository(JdbcClient jdbcClient, ObjectMapper mapper) {
        return new JdbcFieldDefinitionRepository(jdbcClient, mapper);
    }

    /** @return JdbcClient si le service n'en définit pas */
    @Bean
    @ConditionalOnMissingBean
    public JdbcClient fieldsJdbcClient(DataSource dataSource) {
        return JdbcClient.create(dataSource);
    }

    /** @return gestion des définitions */
    @Bean
    @ConditionalOnMissingBean
    public FieldDefinitionService fieldDefinitionService(FieldDefinitionRepository repository,
                                                         List<FieldDefinitionService.SystemField> systemFields,
                                                         @Value("${clinitrak.fields.object-types:}") String objectTypes) {
        Set<String> types = new LinkedHashSet<>();
        Arrays.stream(objectTypes.split(",")).map(String::trim).filter(s -> !s.isEmpty()).forEach(types::add);
        return new FieldDefinitionService(repository, systemFields, types);
    }

    /** @return façade pour les services métier */
    @Bean
    @ConditionalOnMissingBean
    public CustomFields customFields(FieldDefinitionService service, FieldTenantResolver tenantResolver) {
        return new CustomFields(service, tenantResolver);
    }

    /** @return accès JDBC aux valeurs {@code custom_fields} */
    @Bean
    @ConditionalOnMissingBean
    public CustomValuesStore customValuesStore(JdbcClient jdbcClient, ObjectMapper mapper) {
        return new JdbcCustomValuesStore(jdbcClient, mapper);
    }

    /** @return lecture/écriture générique des champs configurables des objets déclarés */
    @Bean
    @ConditionalOnMissingBean
    public CustomValuesService customValuesService(CustomValuesStore store, CustomFields customFields,
                                                   FieldTenantResolver tenantResolver, CustomValuesProperties properties) {
        return new CustomValuesService(store, customFields, tenantResolver, properties);
    }
}
