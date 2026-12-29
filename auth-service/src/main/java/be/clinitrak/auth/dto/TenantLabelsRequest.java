package be.clinitrak.auth.dto;

import jakarta.validation.constraints.NotNull;

import java.util.Map;

/**
 * Libellés personnalisés d'un tenant. Remplacement complet : une clé absente retrouve son libellé par défaut ; une map vide
 * supprime toute personnalisation.
 *
 * @param labels clé stable → texte (80 caractères maximum)
 */
public record TenantLabelsRequest(@NotNull Map<String, String> labels) {
}
