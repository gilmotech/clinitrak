package be.clinitrak.study.fields;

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
 * Tests SQL des stockages de champs configurables sur {@code clinical_studies} et {@code field_definitions}, avec les vraies
 * migrations Liquibase du study-service sur PostgreSQL 16. Table à suppression logique {@code deleted} (booléen), verrou
 * {@code version}, tenant de type UUID (la comparaison passe par {@code CAST(tenant_id AS VARCHAR)}).
 *
 * <p>Ignoré proprement quand Docker est indisponible ({@code disabledWithoutDocker}).
 */
@Testcontainers(disabledWithoutDocker = true)
class StudyJdbcStoresIntegrationTest extends AbstractJdbcStoresIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine")
        .withDatabaseName("clinitrak_study_test").withUsername("clinitrak_test").withPassword("test_password");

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
        return "clinical_studies";
    }

    @Override
    protected String objectType() {
        return "STUDY";
    }

    @Override
    protected String guardColumn() {
        return "current_status";
    }

    @Override
    protected String openGuardValue() {
        return "DRAFT";
    }

    @Override
    protected String lockedGuardValue() {
        return "CLOSED";
    }

    @Override
    protected String versionColumn() {
        return "version";
    }

    @Override
    protected void insertRow(JdbcClient jdbc, UUID id, String tenantId, String guardValue) {
        jdbc.sql("INSERT INTO clinical_studies (id, tenant_id, title, study_type, sponsor_type, current_status) "
                + "VALUES (:id, CAST(:t AS uuid), 'Étude de test', 'INTERVENTIONAL', 'ACADEMIC', :s)")
            .param("id", id).param("t", tenantId).param("s", guardValue).update();
    }

    @Override
    protected void softDelete(JdbcClient jdbc, UUID id) {
        jdbc.sql("UPDATE clinical_studies SET deleted = TRUE WHERE id = :id").param("id", id).update();
    }
}
