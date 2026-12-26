package be.clinitrak.ethics.config;

import be.clinitrak.fields.CustomFields;
import be.clinitrak.fields.CustomValuesProperties;
import be.clinitrak.fields.CustomValuesService;
import be.clinitrak.fields.CustomValuesStore;
import be.clinitrak.fields.FieldTenantResolver;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.ConfigurationPropertySources;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.mock;

/**
 * Vérifie, sans base ni contexte Spring, que la configuration réelle {@code clinitrak.fields} de {@code application.yml}
 * déclare les objets attendus et que {@link CustomValuesService} l'accepte (nom de table, garde d'écriture) au démarrage.
 */
class CustomValuesConfigTest {

    private static CustomValuesProperties load() throws IOException {
        List<PropertySource<?>> sources = new YamlPropertySourceLoader().load("application", new ClassPathResource("application.yml"));
        return new Binder(ConfigurationPropertySources.from(sources)).bind("clinitrak.fields", CustomValuesProperties.class).get();
    }

    @Test
    void realConfigurationDeclaresMainObject() throws IOException {
        CustomValuesProperties p = load();
        assertThat(p.tables()).containsEntry("ETHICS_REVIEW", "ethics_reviews");
        assertThat(p.writeRoles().get("ETHICS_REVIEW").split(",")).contains("ROLE_CE_SECRETARY", "ROLE_CE_COORDINATOR");
        assertThat(p.writeGuards()).containsEntry("ETHICS_REVIEW", "decision=PENDING|MORE_INFO_REQUESTED");
    }

    @Test
    void serviceAcceptsRealConfiguration() throws IOException {
        CustomValuesProperties p = load();
        assertThatCode(() -> new CustomValuesService(mock(CustomValuesStore.class), mock(CustomFields.class),
            mock(FieldTenantResolver.class), p)).doesNotThrowAnyException();
    }
}
