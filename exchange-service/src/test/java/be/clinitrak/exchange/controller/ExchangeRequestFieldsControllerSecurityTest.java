package be.clinitrak.exchange.controller;

import be.clinitrak.exchange.config.SecurityConfig;
import be.clinitrak.exchange.domain.enums.ExternalUserRole;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Garde-fous statiques de l'exposition des champs configurables : le contrôleur externe n'accepte que les rôles
 * externes connus, et l'API générique (définitions, valeurs) reste fermée aux externes dans la configuration de sécurité.
 */
@DisplayName("Champs configurables — garde-fous de sécurité")
class ExchangeRequestFieldsControllerSecurityTest {

    @Test
    @DisplayName("le contrôleur externe exige l'un des rôles ROLE_EXTERNAL_* (exactement ceux de ExternalUserRole)")
    void externalControllerRequiresExternalRole() {
        PreAuthorize pre = ExchangeRequestFieldsController.class.getAnnotation(PreAuthorize.class);
        assertThat(pre).isNotNull();
        for (ExternalUserRole role : ExternalUserRole.values()) {
            assertThat(pre.value()).contains("'EXTERNAL_" + role.name() + "'");
        }
        assertThat(pre.value()).doesNotContain("SUPER_ADMIN", "ADMIN_TENANT", "CTC_MANAGER", "CE_MEMBER");
    }

    @Test
    @DisplayName("l'API générique field-definitions / custom-values est réservée aux rôles internes dans SecurityConfig")
    void genericApiRestrictedToInternalRoles() throws Exception {
        String src = Files.readString(Path.of("src/main/java/" + SecurityConfig.class.getName().replace('.', '/') + ".java"));
        int i = src.indexOf("\"/api/v1/exchange/field-definitions/**\", \"/api/v1/exchange/custom-values/**\"");
        assertThat(i).isPositive();
        String rule = src.substring(i, src.indexOf(".requestMatchers(\"/api/v1/exchange/requests/**\")", i));
        assertThat(rule).contains(".hasAnyRole(\"CTC_MANAGER\", \"CTC_COORDINATOR\", \"SUPER_ADMIN\", \"CE_MEMBER\", \"ADMIN_TENANT\")")
            .doesNotContain("EXTERNAL").doesNotContain("authenticated");
    }
}
