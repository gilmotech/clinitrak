package be.clinitrak.billing.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

/** Création ou remplacement du contenu d'un brouillon. */
public record InvoiceRequest(
    @NotBlank @Size(max = 255) String customerName,
    @Size(max = 30) String customerVat,
    @Size(max = 500) String customerAddress,
    @Size(max = 64) String studyId,
    @Size(max = 64) String contractId,
    @Pattern(regexp = "[A-Z]{3}") String currency,
    LocalDate dueDate,
    @Size(max = 4000) String notes,
    @NotEmpty @Size(max = 200) List<@Valid InvoiceLineRequest> lines) {
}
