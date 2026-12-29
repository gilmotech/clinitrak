package be.clinitrak.ethics.dto;

import be.clinitrak.ethics.domain.enums.ReviewDecision;
import jakarta.validation.constraints.NotNull;

/**
 * Décision prise en séance pour un point d'ordre du jour.
 *
 * <p>Elle est consignée sur le point ; la décision officielle de l'avis reste saisie via
 * {@code PATCH /reviews/{id}/decision}.
 *
 * @param decision décision du comité (obligatoire)
 * @param comments résumé de la discussion
 */
public record AgendaItemDecisionRequest(@NotNull ReviewDecision decision, String comments) {}
