package be.clinitrak.auth.license;

import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.entity.TenantModule;
import be.clinitrak.auth.domain.repository.TenantRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DisplayName("Licence signée — vérification, états, source de droits")
class LicenseServiceTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 6, 15);
    private static final ZoneId ZONE = ZoneId.of("Europe/Brussels");

    @TempDir Path dir;
    KeyPair keys;
    DeploymentProperties props;
    LicenseService service;

    private Clock clockOn(LocalDate d) {
        return Clock.fixed(d.atTime(12, 0).atZone(ZONE).toInstant(), ZONE);
    }

    private List<Map<String, Object>> modules() {
        return List.of(Map.of("code", "CTC"), Map.of("code", "ETHICS"));
    }

    @BeforeEach
    void setUp() throws Exception {
        keys = LicenseTestSupport.newKeyPair();
        props = new DeploymentProperties(DeploymentMode.ON_PREMISE, dir.resolve("clinitrak.license").toString(),
            LicenseTestSupport.publicKeyBase64(keys), 30, 60);
        service = new LicenseService(props, clockOn(TODAY));
    }

    @Test
    @DisplayName("sans fichier : MISSING ; import valide : installée, persistée et rechargée au redémarrage")
    void importAndReload() {
        assertThat(service.state()).isEqualTo(LicenseState.MISSING);
        String jws = LicenseTestSupport.sign(keys, "hopital-x", TODAY.minusDays(10), TODAY.plusDays(100), modules());

        License l = service.importLicense(jws);
        assertThat(l.modules()).extracting(License.Module::code).containsExactly("CTC", "ETHICS");
        assertThat(service.state()).isEqualTo(LicenseState.ACTIVE);
        assertThat(Files.exists(dir.resolve("clinitrak.license"))).isTrue();

        LicenseService reloaded = new LicenseService(props, clockOn(TODAY));
        assertThat(reloaded.current()).isPresent();
        assertThat(reloaded.current().get().licenseId()).isEqualTo("LIC-1");
    }

    @Test
    @DisplayName("signature d'une autre clé, texte altéré ou autre tenant : refusés")
    void rejected() throws Exception {
        KeyPair other = LicenseTestSupport.newKeyPair();
        String forged = LicenseTestSupport.sign(other, "hopital-x", TODAY, TODAY.plusDays(10), modules());
        assertThatThrownBy(() -> service.importLicense(forged)).isInstanceOf(InvalidLicenseException.class);

        String good = LicenseTestSupport.sign(keys, "hopital-x", TODAY, TODAY.plusDays(10), modules());
        assertThatThrownBy(() -> service.importLicense(good.substring(0, good.length() - 3) + "abc"))
            .isInstanceOf(InvalidLicenseException.class);

        service.importLicense(good);
        String otherTenant = LicenseTestSupport.sign(keys, "autre", TODAY, TODAY.plusDays(10), modules());
        assertThatThrownBy(() -> service.importLicense(otherTenant)).isInstanceOf(InvalidLicenseException.class)
            .hasMessageContaining("hopital-x");
        assertThat(service.current().get().tenantSlug()).isEqualTo("hopital-x");
    }

    @Test
    @DisplayName("cycle : ACTIVE (fin incluse) → GRACE 30 j → READ_ONLY 60 j → EXPIRED")
    void lifecycle() {
        LocalDate until = LocalDate.of(2026, 6, 30);
        service.importLicense(LicenseTestSupport.sign(keys, "hopital-x", LocalDate.of(2026, 1, 1), until, modules()));
        assertThat(service.stateOn(LocalDate.of(2025, 12, 31))).isEqualTo(LicenseState.NOT_STARTED);
        assertThat(service.stateOn(until)).isEqualTo(LicenseState.ACTIVE);
        assertThat(service.stateOn(until.plusDays(1))).isEqualTo(LicenseState.GRACE);
        assertThat(service.stateOn(until.plusDays(30))).isEqualTo(LicenseState.GRACE);
        assertThat(service.stateOn(until.plusDays(31))).isEqualTo(LicenseState.READ_ONLY);
        assertThat(service.stateOn(until.plusDays(90))).isEqualTo(LicenseState.READ_ONLY);
        assertThat(service.stateOn(until.plusDays(91))).isEqualTo(LicenseState.EXPIRED);
    }

    @Test
    @DisplayName("lecture seule : seulement en ON_PREMISE et pendant sa fenêtre")
    void readOnlyFlag() {
        LocalDate until = TODAY.minusDays(40);   // aujourd'hui = fin + 40 jours → lecture seule
        service.importLicense(LicenseTestSupport.sign(keys, "hopital-x", until.minusDays(365), until, modules()));
        assertThat(service.isReadOnly()).isTrue();

        LicenseService saas = new LicenseService(
            new DeploymentProperties(DeploymentMode.SAAS, props.licenseFile(), props.publicKey(), 30, 60), clockOn(TODAY));
        assertThat(saas.isReadOnly()).isFalse();
    }

    @Test
    @DisplayName("source de droits : modules de la licence pour le tenant désigné, vide pour un autre")
    void entitlementSource() {
        service.importLicense(LicenseTestSupport.sign(keys, "hopital-x", TODAY.minusDays(1), TODAY.plusDays(100),
            List.of(Map.of("code", "CTC"), Map.of("code", "ETHICS", "validUntil", TODAY.plusDays(10).toString()))));
        TenantRepository tenants = mock(TenantRepository.class);
        UUID mine = UUID.randomUUID();
        UUID other = UUID.randomUUID();
        when(tenants.findById(mine)).thenReturn(Optional.of(Tenant.builder().slug("hopital-x").name("X").build()));
        when(tenants.findById(other)).thenReturn(Optional.of(Tenant.builder().slug("autre").name("Y").build()));
        LicenseEntitlementSource source = new LicenseEntitlementSource(service, tenants);

        List<TenantModule> rights = source.findByTenantId(mine);
        assertThat(rights).extracting(TenantModule::getModuleCode).containsExactly("CTC", "ETHICS");
        TenantModule ctc = rights.get(0);
        assertThat(ctc.getEndDate()).isEqualTo(TODAY.plusDays(100 + 30 + 60));   // fin + grâce + lecture seule
        assertThat(rights.get(1).getEndDate()).isEqualTo(TODAY.plusDays(10));     // fin propre au module, sans grâce
        assertThat(ctc.isEffectiveOn(TODAY)).isTrue();
        assertThat(source.findByTenantId(other)).isEmpty();
    }
}
