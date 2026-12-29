package be.clinitrak.auth.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;
import java.util.UUID;

/**
 * Tenant et ses modules actuellement effectifs.
 *
 * @param id            identifiant du tenant (UUID utilisé dans les JWT et les URL {@code /tenants/{id}/modules})
 * @param slug          identifiant court
 * @param name          nom complet
 * @param domain        domaine personnalisé
 * @param contactEmail  email de contact
 * @param active        tenant actif
 * @param activeModules codes des modules effectifs aujourd'hui, triés
 */
@Schema(description = "Tenant et ses modules effectifs")
public record TenantResponse(
    UUID id, String slug, String name, String domain, String contactEmail,
    boolean active, List<String> activeModules
) {
}
