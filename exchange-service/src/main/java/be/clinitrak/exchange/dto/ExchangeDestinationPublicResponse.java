package be.clinitrak.exchange.dto;

/**
 * Destination proposée au portail. Ne contient jamais les rôles internes destinataires.
 *
 * @param code        code stable à envoyer dans {@code destination} à la création d'une demande
 * @param label       libellé affiché
 * @param description description facultative
 */
public record ExchangeDestinationPublicResponse(String code, String label, String description) {
}
