package be.clinitrak.fields;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.JdbcClientAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.ObjectMapper;

/**
 * Reproduit l'ordre réel de démarrage : configuration utilisateur (FieldTenantResolver), puis auto-configurations
 * de Spring Boot (DataSource, JdbcClient) et celle de la bibliothèque. Régression : sans ordonnancement après le
 * DataSource, {@code CustomFields} n'était pas créé.
 */
class CustomFieldsAutoConfigurationContextTest {

    /** Configuration du service hôte : fournit uniquement le résolveur de tenant. */
    @Configuration
    static class HostConfig {
        @Bean
        FieldTenantResolver fieldTenantResolver() {
            return () -> "t1";
        }

        @Bean
        ObjectMapper objectMapper() {
            return new ObjectMapper();
        }
    }

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
        .withPropertyValues("spring.datasource.url=jdbc:h2:mem:cf;DB_CLOSE_DELAY=-1")
        .withConfiguration(AutoConfigurations.of(
            // volontairement listée AVANT les auto-configurations de Boot : l'ordre doit venir des annotations
            CustomFieldsAutoConfiguration.class, DataSourceAutoConfiguration.class, JdbcClientAutoConfiguration.class));

    @Test
    @DisplayName("Avec résolveur de tenant et DataSource, CustomFields est créé")
    void createsBeansWhenDataSourcePresent() {
        runner.withUserConfiguration(HostConfig.class).run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(context).hasSingleBean(CustomFields.class);
            assertThat(context).hasSingleBean(FieldDefinitionService.class);
            assertThat(context).hasSingleBean(CustomValuesService.class);
        });
    }

    @Test
    @DisplayName("Sans FieldTenantResolver, rien n'est créé")
    void skippedWithoutTenantResolver() {
        runner.run(context -> assertThat(context).doesNotHaveBean(CustomFields.class));
    }
}
