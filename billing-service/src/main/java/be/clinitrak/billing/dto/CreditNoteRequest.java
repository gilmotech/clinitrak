package be.clinitrak.billing.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Création d'une note de crédit sur une facture émise.
 *
 * @param reason motif, obligatoire (repris dans les notes du document)
 * @param lines  lignes à créditer, en montants positifs ; vide ou absent = crédit total du solde restant
 *               (seulement si aucune autre note de crédit active n'existe sur la facture)
 */
public record CreditNoteRequest(
    @NotBlank @Size(max = 500) String reason,
    @Valid @Size(max = 200) List<InvoiceLineRequest> lines) {
}
