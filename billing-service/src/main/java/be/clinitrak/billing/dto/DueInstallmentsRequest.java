package be.clinitrak.billing.dto;

import java.time.LocalDate;

/**
 * Génération des échéances dues d'un contrat.
 *
 * @param upTo date limite incluse (aujourd'hui si absente) : toutes les échéances datées au plus tard ce jour
 */
public record DueInstallmentsRequest(LocalDate upTo) {
}
