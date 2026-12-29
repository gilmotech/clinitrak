package be.clinitrak.ethics.dto;

import be.clinitrak.ethics.domain.enums.ReviewDocumentKind;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/**
 * Rattache un document de document-service à un avis.
 *
 * @param documentId identifiant du document dans document-service (obligatoire)
 * @param kind       nature du document (obligatoire)
 * @param title      intitulé affiché (obligatoire)
 */
public record ReviewDocumentRequest(@NotNull UUID documentId, @NotNull ReviewDocumentKind kind, @NotBlank String title) {}
