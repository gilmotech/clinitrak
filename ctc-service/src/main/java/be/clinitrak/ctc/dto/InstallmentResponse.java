package be.clinitrak.ctc.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Échéance de facturation.
 *
 * @param position rang à partir de 1 (référence stable)
 * @param label    libellé facultatif
 * @param dueDate  date à partir de laquelle l'échéance est facturable
 * @param amount   montant hors TVA
 */
public record InstallmentResponse(int position, String label, LocalDate dueDate, BigDecimal amount) {
}
