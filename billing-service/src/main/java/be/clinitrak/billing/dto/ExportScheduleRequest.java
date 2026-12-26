package be.clinitrak.billing.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/**
 * Envoi mensuel planifié.
 *
 * @param profileId     profil à envoyer
 * @param destinationId destination
 * @param dayOfMonth    jour du mois (1 à 28) à partir duquel le mois précédent est envoyé
 * @param enabled       actif ou suspendu
 */
public record ExportScheduleRequest(@NotNull UUID profileId, @NotNull UUID destinationId, @Min(1) @Max(28) int dayOfMonth, boolean enabled) {
}
