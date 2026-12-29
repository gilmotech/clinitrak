package be.clinitrak.auth.tenant;

import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.license.DeploymentMode;
import be.clinitrak.auth.license.DeploymentProperties;
import be.clinitrak.auth.license.License;
import be.clinitrak.auth.license.LicenseService;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DisplayName("Résolution du tenant — mode ON_PREMISE (tenant fixe) et SAAS (inchangé)")
class TenantResolverOnPremiseTest {

    private static DeploymentProperties props(DeploymentMode mode) {
        return new DeploymentProperties(mode, "./l", "", 30, 60);
    }

    private static LicenseService licenseFor(String slug) {
        LicenseService ls = mock(LicenseService.class);
        License l = new License("L1", "Client", slug, LocalDate.of(2026, 1, 1), LocalDate.of(2027, 1, 1),
            List.of(), Map.of());
        when(ls.current()).thenReturn(slug == null ? Optional.empty() : Optional.of(l));
        return ls;
    }

    private static TenantResolver resolver(DeploymentMode mode, String licenseSlug) {
        return new TenantResolver("clinitrak.be", props(mode), licenseFor(licenseSlug));
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    @Test
    @DisplayName("ON_PREMISE sans X-Tenant-ID : tenant de la licence")
    void onPremiseDefaultsToLicenseTenant() {
        assertThat(resolver(DeploymentMode.ON_PREMISE, "saintluc").resolve(null, "intranet.local")).isEqualTo("saintluc");
        assertThat(resolver(DeploymentMode.ON_PREMISE, "saintluc").resolve("  ", "localhost")).isEqualTo("saintluc");
    }

    @Test
    @DisplayName("ON_PREMISE : header identique accepté (casse ignorée), différent refusé")
    void onPremiseExplicitHeader() {
        TenantResolver r = resolver(DeploymentMode.ON_PREMISE, "saintluc");
        assertThat(r.resolve("SaintLuc", "localhost")).isEqualTo("saintluc");
        assertThatThrownBy(() -> r.resolve("erasme", "localhost")).isInstanceOf(TenantMismatchException.class);
    }

    @Test
    @DisplayName("ON_PREMISE sans licence chargée : aucun tenant imposé")
    void onPremiseNoLicense() {
        assertThat(resolver(DeploymentMode.ON_PREMISE, null).resolve(null, "localhost")).isNull();
        assertThat(resolver(DeploymentMode.ON_PREMISE, null).resolve("x", "localhost")).isEqualTo("x");
    }

    @Test
    @DisplayName("SAAS : comportement inchangé, licence ignorée")
    void saasUnchanged() {
        TenantResolver r = resolver(DeploymentMode.SAAS, "saintluc");
        assertThat(r.resolve(null, "localhost")).isNull();
        assertThat(r.resolve("Erasme", "localhost")).isEqualTo("erasme");
        assertThat(r.resolve(null, "erasme.clinitrak.be")).isEqualTo("erasme");
    }

    @Test
    @DisplayName("filtre ON_PREMISE : contexte posé sans header ; header étranger => 403 ProblemDetail, chaîne non appelée")
    void filterBehaviour() throws Exception {
        TenantRepository repo = mock(TenantRepository.class);
        Tenant t = Tenant.builder().slug("saintluc").name("SL").build();
        t.setId(UUID.randomUUID());
        when(repo.findBySlugAndActiveTrue("saintluc")).thenReturn(Optional.of(t));
        TenantFilter filter = new TenantFilter(repo, resolver(DeploymentMode.ON_PREMISE, "saintluc"));

        AtomicReference<String> seen = new AtomicReference<>();
        FilterChain chain = (rq, rs) -> seen.set(TenantContext.getTenantId());
        MockHttpServletResponse ok = new MockHttpServletResponse();
        filter.doFilter(new MockHttpServletRequest("POST", "/api/v1/auth/login"), ok, chain);
        assertThat(seen.get()).isEqualTo(t.getId().toString());
        assertThat(ok.getStatus()).isEqualTo(200);

        seen.set(null);
        MockHttpServletRequest foreign = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        foreign.addHeader("X-Tenant-ID", "erasme");
        MockHttpServletResponse denied = new MockHttpServletResponse();
        filter.doFilter(foreign, denied, chain);
        assertThat(denied.getStatus()).isEqualTo(403);
        assertThat(denied.getContentType()).startsWith("application/problem+json");
        assertThat(denied.getContentAsString()).contains("\"status\":403").doesNotContain("erasme");
        assertThat(seen.get()).isNull();
    }
}
