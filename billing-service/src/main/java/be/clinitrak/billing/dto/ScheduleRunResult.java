package be.clinitrak.billing.dto;

import java.util.UUID;

/**
 * Résultat d'un envoi planifié exécuté par le job.
 *
 * @param scheduleId envoi planifié
 * @param profileName nom du profil (null si supprimé)
 * @param destinationName nom de la destination (null si supprimée)
 * @param status     {@code SENT} ou {@code FAILED}
 * @param error      motif court en cas d'échec
 */
public record ScheduleRunResult(UUID scheduleId, String profileName, String destinationName, String status, String error) {
}
