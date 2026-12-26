package be.clinitrak.exchange.tenant;

import be.clinitrak.exchange.exception.ExchangeException;
import be.clinitrak.exchange.module.TenantModuleDirectory;
import be.clinitrak.exchange.module.TenantModuleDirectory.TenantInfo;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DisplayName("ExchangeTenants - résolution vers l'UUID canonique")
class ExchangeTenantsTest {

    static final UUID ID = UUID.randomUUID();
    static final TenantInfo INFO = new TenantInfo(ID, "saintluc", List.of("EXCHANGE"));

    TenantModuleDirectory directory = mock(TenantModuleDirectory.class);
    ExchangeTenants tenants = new ExchangeTenants(directory);

    @Test
    @DisplayName("externe : le slug est résolu en UUID ; le slug reste accepté en lecture")
    void externalSlug() {
        when(directory.infoOf("saintluc")).thenReturn(Optional.of(INFO));

        TenantScope scope = tenants.external("saintluc");

        assertThat(scope.canonicalId()).isEqualTo(ID.toString());
        assertThat(scope.acceptedIds()).containsExactly(ID.toString(), "saintluc");
        assertThat(scope.legacyIds()).containsExactly("saintluc");
    }

    @Test
    @DisplayName("externe : tenant absent 400, inconnu 404, annuaire indisponible 503 ; jamais de repli sur le slug")
    void externalFailures() {
        when(directory.infoOf("inconnu")).thenReturn(Optional.empty());
        when(directory.infoOf("panne")).thenThrow(new IllegalStateException("auth-service injoignable"));

        assertThatThrownBy(() -> tenants.external(null)).isInstanceOf(ExchangeException.class)
            .extracting("status").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThatThrownBy(() -> tenants.external("  ")).isInstanceOf(ExchangeException.class)
            .extracting("status").isEqualTo(HttpStatus.BAD_REQUEST);
        assertThatThrownBy(() -> tenants.external("inconnu")).isInstanceOf(ExchangeException.class)
            .extracting("status").isEqualTo(HttpStatus.NOT_FOUND);
        assertThatThrownBy(() -> tenants.external("panne")).isInstanceOf(ExchangeException.class)
            .extracting("status").isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
    }

    @Test
    @DisplayName("externe : un UUID fourni par le client est vérifié dans l'annuaire")
    void externalUuidIsVerified() {
        String made = UUID.randomUUID().toString();
        when(directory.infoOf(made)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> tenants.external(made)).isInstanceOf(ExchangeException.class)
            .extracting("status").isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    @DisplayName("interne : l'UUID du jeton est repris sans appel obligatoire à l'annuaire ; le slug est ajouté s'il est connu")
    void internalUuid() {
        when(directory.infoOf(ID.toString())).thenReturn(Optional.of(INFO));

        TenantScope scope = tenants.internal(ID.toString().toUpperCase());

        assertThat(scope.canonicalId()).isEqualTo(ID.toString());
        assertThat(scope.acceptedIds()).containsExactly(ID.toString(), "saintluc");
    }

    @Test
    @DisplayName("interne : annuaire indisponible ou tenant inconnu = lecture limitée à l'UUID, sans échec")
    void internalUuidWithoutDirectory() {
        when(directory.infoOf(anyString())).thenThrow(new IllegalStateException("panne"));

        TenantScope scope = tenants.internal(ID.toString());

        assertThat(scope.acceptedIds()).containsExactly(ID.toString());
        assertThat(scope.legacyIds()).isEmpty();
    }

    @Test
    @DisplayName("interne : un slug est résolu comme pour un externe ; absent = 400")
    void internalSlugAndBlank() {
        when(directory.infoOf("saintluc")).thenReturn(Optional.of(INFO));

        assertThat(tenants.internal("saintluc").canonicalId()).isEqualTo(ID.toString());
        assertThatThrownBy(() -> tenants.internal(null)).isInstanceOf(ExchangeException.class)
            .extracting("status").isEqualTo(HttpStatus.BAD_REQUEST);
        verify(directory, never()).canonicalIdOf(anyString());
    }
}
