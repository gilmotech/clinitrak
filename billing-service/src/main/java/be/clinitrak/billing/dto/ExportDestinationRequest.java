package be.clinitrak.billing.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Destination webhook à enregistrer. Le jeton n'est jamais relu : à la modification, un jeton absent conserve l'existant,
 * {@code clearToken} le supprime.
 *
 * @param name       nom unique par établissement
 * @param url        URL https de réception
 * @param headerName en-tête d'authentification (Authorization par défaut)
 * @param token      valeur complète de l'en-tête (ex. {@code Bearer abc}) ; stockée chiffrée
 * @param clearToken supprimer le jeton enregistré
 * @param signingSecret secret de signature HMAC-SHA256 (le destinataire vérifie {@code X-CliniTrak-Signature}) ; même règle de conservation
 * @param clearSigningSecret supprimer le secret de signature
 */
public record ExportDestinationRequest(
    @NotBlank @Size(max = 100) String name,
    @NotBlank @Size(max = 500) String url,
    @Size(max = 40) String headerName,
    @Size(max = 512) String token,
    boolean clearToken,
    @Size(max = 200) String signingSecret,
    boolean clearSigningSecret) {
}
