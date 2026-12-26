package be.clinitrak.admin.repository;

import be.clinitrak.admin.domain.entity.AdminTenant;
import be.clinitrak.admin.domain.repository.AdminTenantRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.AuditorAware;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Prouve l'écriture réelle de {@code AdminTenant.configuration} (String mappée sur une colonne {@code jsonb}) : sans
 * conversion explicite, PostgreSQL refuse l'insertion d'un {@code varchar} dans une colonne {@code jsonb}.
 */
@DataJpaTest
@Testcontainers
@Import(AdminTenantConfigurationJsonbWriteTest.AuditingStub.class)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@DisplayName("AdminTenant.configuration — écriture jsonb sur PostgreSQL réel")
class AdminTenantConfigurationJsonbWriteTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
        .withDatabaseName("clinitrak_admin_test")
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

    /** Fournit l'auditeur requis par {@code @EnableJpaAuditing} (la configuration d'audit n'est pas chargée). */
    @TestConfiguration
    static class AuditingStub {
        @Bean
        AuditorAware<String> auditorProvider() {
            return () -> Optional.of("test");
        }
    }

    @Autowired
    private AdminTenantRepository repository;

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    @DisplayName("save — un document JSON est écrit en jsonb et relu tel quel")
    void save_writesJsonbColumn() {
        AdminTenant tenant = new AdminTenant();
        tenant.setName("Tenant jsonb");
        tenant.setSlug("jsonb-test");
        tenant.setConfiguration("{\"timezone\":\"Europe/Brussels\",\"quota\":5}");

        AdminTenant saved = repository.saveAndFlush(tenant);

        String type = jdbc.queryForObject("select pg_typeof(configuration)::text from admin_tenants where id = ?", String.class, saved.getId());
        String timezone = jdbc.queryForObject("select configuration ->> 'timezone' from admin_tenants where id = ?", String.class, saved.getId());
        assertThat(type).isEqualTo("jsonb");
        assertThat(timezone).isEqualTo("Europe/Brussels");
    }
}
