package be.clinitrak.auth.repository;

import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.repository.TenantRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.data.domain.AuditorAware;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Prouve l'écriture réelle de {@code Tenant.settings} (String mappée sur une colonne {@code jsonb}) : sans conversion
 * explicite, PostgreSQL refuse l'insertion d'un {@code varchar} dans une colonne {@code jsonb}.
 */
@DataJpaTest
@Testcontainers
@Import(TenantSettingsJsonbWriteTest.AuditingStub.class)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@DisplayName("Tenant.settings — écriture jsonb sur PostgreSQL réel")
class TenantSettingsJsonbWriteTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
        .withDatabaseName("clinitrak_auth_test")
        .withUsername("clinitrak")
        .withPassword("test_password");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
        registry.add("spring.liquibase.enabled", () -> "false");
    }

    /** Fournit l'auditeur requis par {@code @EnableJpaAuditing} (la configuration de sécurité n'est pas chargée). */
    @TestConfiguration
    static class AuditingStub {
        @Bean
        AuditorAware<String> auditorProvider() {
            return () -> Optional.of("test");
        }
    }

    @Autowired
    private TenantRepository repository;

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    @DisplayName("save — un document JSON est écrit en jsonb et relu tel quel")
    void save_writesJsonbColumn() {
        Tenant tenant = Tenant.builder().slug("jsonb-test").name("Tenant jsonb")
            .settings("{\"timezone\":\"Europe/Brussels\",\"locale\":\"fr-BE\"}").build();

        Tenant saved = repository.saveAndFlush(tenant);

        String type = jdbc.queryForObject("select pg_typeof(settings)::text from tenants where id = ?", String.class, saved.getId());
        String timezone = jdbc.queryForObject("select settings ->> 'timezone' from tenants where id = ?", String.class, saved.getId());
        assertThat(type).isEqualTo("jsonb");
        assertThat(timezone).isEqualTo("Europe/Brussels");
    }

    @Test
    @DisplayName("save — des paramètres absents restent NULL")
    void save_nullSettings() {
        Tenant saved = repository.saveAndFlush(Tenant.builder().slug("no-settings").name("Sans paramètres").build());

        Integer nulls = jdbc.queryForObject("select count(*) from tenants where id = ? and settings is null", Integer.class, saved.getId());
        assertThat(nulls).isEqualTo(1);
    }
}
