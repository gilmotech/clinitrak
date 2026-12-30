package be.clinitrak.fields;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfiguration;

/**
 * Garde-fou : l'auto-configuration dépend de {@code @ConditionalOnBean(DataSource)}. Si elle n'est pas ordonnée
 * après celle du DataSource, la condition est fausse au démarrage réel et aucun bean ({@code CustomFields}...)
 * n'est créé (régression constatée au premier démarrage de study-service).
 */
class CustomFieldsAutoConfigurationOrderTest {

    @Test
    @DisplayName("L'auto-configuration est évaluée après celle du DataSource")
    void orderedAfterDataSource() {
        AutoConfiguration annotation = CustomFieldsAutoConfiguration.class.getAnnotation(AutoConfiguration.class);
        assertThat(annotation.afterName())
            .contains("org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration");
    }
}
