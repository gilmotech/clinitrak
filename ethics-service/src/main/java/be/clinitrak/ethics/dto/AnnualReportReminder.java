package be.clinitrak.ethics.dto;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Rappel de rapport annuel à envoyer.
 *
 * @param reportId     rapport annuel
 * @param studyId      étude
 * @param studyNumber  numéro de l'étude, si connue localement
 * @param studyTitle   titre de l'étude, si connue localement
 * @param reportYear   année du rapport
 * @param dueDate      échéance
 * @param daysUntilDue jours restants (négatif si en retard)
 * @param threshold    seuil : J-60, J-30 ou J-0
 */
public record AnnualReportReminder(UUID reportId, UUID studyId, String studyNumber, String studyTitle,
                                   int reportYear, LocalDate dueDate, long daysUntilDue, String threshold) {}
