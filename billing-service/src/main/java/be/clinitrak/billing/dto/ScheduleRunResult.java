package be.clinitrak.billing.dto;

import java.util.UUID;

/**
 * Résultat d'un envoi planifié exécuté par le job.
 *
 * @param scheduleId envoi planifié
 * @param status     {@code SENT} ou {@code FAILED}
 * @param error      motif court en cas d'échec
 */
public record ScheduleRunResult(UUID scheduleId, String status, String error) {
}
