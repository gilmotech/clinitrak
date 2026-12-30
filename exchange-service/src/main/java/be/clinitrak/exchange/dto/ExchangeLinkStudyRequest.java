package be.clinitrak.exchange.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Liaison d'une demande acceptée à une étude interne.
 *
 * @param studyId identifiant de l'étude dans study-service
 */
public record ExchangeLinkStudyRequest(@NotBlank String studyId) {}
