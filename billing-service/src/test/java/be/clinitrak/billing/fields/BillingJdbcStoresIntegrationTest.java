package be.clinitrak.billing.fields;

import be.clinitrak.fields.conformance.AbstractJdbcStoresIntegrationTest;
import liquibase.integration.spring.SpringLiquibase;
import org.junit.jupiter.api.BeforeAll;
import org.springframework.core.io.DefaultResourceLoader;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.sql.DataSource;
import java.util.UUID;

/**
 * Tests SQL des stockages de champs configurables sur {@code invoices} et {@code field_definitions}, avec les vraies
 * migrations Liquibase du billing-service (V1 à V10) sur PostgreSQL 16. Table à suppression logique {@code deleted_at}
 * et verrou {@code version_lock}, tenant en VARCHAR.
 *
 * <p>Ignoré proprement quand Docker est indisponible ({@code disabledWithoutDocker}).
 */
@Testcontainers(disabledWithoutDocker = true)
class BillingJdbcStoresIntegrationTest extends AbstractJdbcStoresIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine")
        .withDatabaseName("clinitrak_billing_test").withUsername("clinitrak_test").withPassword("test_password");

    private static DataSource dataSource;

    @BeforeAll
    static void migrate() throws Exception {
        dataSource = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        SpringLiquibase liquibase = new SpringLiquibase();
        liquibase.setDataSource(dataSource);
        liquibase.setResourceLoader(new DefaultResourceLoader());
        liquibase.setChangeLog("classpath:db/changelog/db.changelog-master.xml");
        liquibase.afterPropertiesSet();
    }

    @Override
    protected DataSource dataSource() {
        return dataSource;
    }

    @Override
    protected String table() {
        return "invoices";
    }

    @Override
    protected String objectType() {
        return "INVOICE";
    }

    @Override
    protected String guardColumn() {
        return "status";
    }

    @Override
    protected String openGuardValue() {
        return "DRAFT";
    }

    @Override
    protected String lockedGuardValue() {
        return "ISSUED";
    }

    @Override
    protected String versionColumn() {
        return "version_lock";
    }

    @Override
    protected void insertRow(JdbcClient jdbc, UUID id, String tenantId, String guardValue) {
        jdbc.sql("INSERT INTO invoices (id, tenant_id, status, customer_name) VALUES (:id, :t, :s, 'Client de test')")
            .param("id", id).param("t", tenantId).param("s", guardValue).update();
    }

    @Override
    protected void softDelete(JdbcClient jdbc, UUID id) {
        jdbc.sql("UPDATE invoices SET deleted_at = NOW() WHERE id = :id").param("id", id).update();
    }
}
