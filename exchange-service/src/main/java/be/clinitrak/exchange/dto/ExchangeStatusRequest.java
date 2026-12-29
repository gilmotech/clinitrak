package be.clinitrak.exchange.dto;

import be.clinitrak.exchange.domain.enums.ExchangeStatus;
import jakarta.validation.constraints.NotNull;

/**
 * Changement de statut d'une demande par le personnel interne.
 *
 * @param status nouveau statut (transition vérifiée côté service)
 */
public record ExchangeStatusRequest(@NotNull ExchangeStatus status) {}
