package be.clinitrak.exchange.dto;

import be.clinitrak.exchange.domain.enums.OpinionVerdict;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Avis officiel du comité sur une demande (vue interne uniquement).
 *
 * @param id         identifiant de l'avis
 * @param authorName nom affichable de l'auteur
 * @param verdict    sens de l'avis
 * @param comment    motivation
 * @param createdAt  date de création
 */
public record ExchangeOpinionResponse(UUID id, String authorName, OpinionVerdict verdict, String comment, LocalDateTime createdAt) {
}
