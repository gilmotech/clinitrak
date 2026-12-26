package be.clinitrak.exchange.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/**
 * Corps de {@code PUT /api/v1/exchange/requests/{id}/assignee}.
 *
 * @param userId utilisateur interne du même tenant à qui attribuer la demande
 */
public record ExchangeAssigneeRequest(@NotNull UUID userId) {
}
