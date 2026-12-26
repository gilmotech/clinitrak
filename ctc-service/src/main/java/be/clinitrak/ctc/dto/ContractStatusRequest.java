package be.clinitrak.ctc.dto;

import be.clinitrak.ctc.domain.enums.ContractStatus;
import jakarta.validation.constraints.NotNull;

/**
 * DTO de changement de statut d'un contrat financier.
 *
 * @param status nouveau statut (obligatoire)
 */
public record ContractStatusRequest(@NotNull ContractStatus status) {}
