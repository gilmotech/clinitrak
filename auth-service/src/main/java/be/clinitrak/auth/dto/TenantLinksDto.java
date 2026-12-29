package be.clinitrak.auth.dto;

import jakarta.validation.constraints.Size;

/**
 * Liens externes configurables d'un établissement. Seuls les liens y figurent : jamais d'autre réglage du tenant.
 *
 * @param dataCollectUrl adresse de DataCollect ({@code https://...}, ou {@code http://localhost...} en développement) ;
 *                       {@code null} ou vide : aucun lien (la clé est alors toujours présente, à {@code null}, dans les réponses)
 */
public record TenantLinksDto(@com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS) @Size(max = 500) String dataCollectUrl) {
}
