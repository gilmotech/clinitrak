package be.clinitrak.exchange.dto;

import be.clinitrak.exchange.domain.enums.OpinionVerdict;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Corps de {@code POST /api/v1/exchange/requests/{id}/opinions}.
 *
 * @param verdict sens de l'avis
 * @param comment motivation (obligatoire, 4000 caractères au plus)
 */
public record ExchangeOpinionCreateRequest(@NotNull OpinionVerdict verdict, @NotBlank @Size(max = 4000) String comment) {
}
