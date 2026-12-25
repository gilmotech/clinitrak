package be.clinitrak.billing.dto;

import java.time.LocalDate;
import java.util.UUID;

/** Envoi planifié renvoyé à l'API (noms du profil et de la destination, vides si l'un d'eux a été supprimé). */
public record ExportScheduleResponse(UUID id, UUID profileId, String profileName, UUID destinationId, String destinationName,
                                     int dayOfMonth, boolean enabled, LocalDate lastRunOn) {
}
