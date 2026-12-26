package be.clinitrak.ethics.dto;

import jakarta.validation.constraints.Min;

import java.util.UUID;

/**
 * Modification d'un point d'ordre du jour (l'étude ne change pas ; l'avis peut être précisé).
 *
 * @param reviewId        avis (n° CE) examiné à ce point, de la même étude ; null pour ne pas lier d'avis
 * @param itemOrder       rang dans l'ordre du jour
 * @param itemType        type libre
 * @param durationMinutes durée prévue
 * @param comments        commentaires
 */
public record AgendaItemUpdateRequest(UUID reviewId, @Min(1) int itemOrder, String itemType, int durationMinutes, String comments) {}
