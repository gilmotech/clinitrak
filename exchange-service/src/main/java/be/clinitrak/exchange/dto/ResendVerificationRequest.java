package be.clinitrak.exchange.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

/**
 * Demande de renvoi du courriel de vérification.
 *
 * @param email adresse e-mail du compte à vérifier
 */
public record ResendVerificationRequest(@NotBlank @Email String email) {}
