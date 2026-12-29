package be.clinitrak.ethics.dto;

import be.clinitrak.ethics.domain.entity.ReviewDocument;
import be.clinitrak.ethics.domain.enums.ReviewDocumentKind;

import java.util.UUID;

/**
 * Document rattaché à un avis (le fichier se télécharge via document-service avec {@code documentId}).
 *
 * @param id         identifiant de la référence
 * @param documentId identifiant dans document-service
 * @param kind       nature
 * @param title      intitulé
 */
public record ReviewDocumentResponse(UUID id, UUID documentId, ReviewDocumentKind kind, String title) {

    /** @param d entité @return réponse */
    public static ReviewDocumentResponse from(ReviewDocument d) {
        return new ReviewDocumentResponse(d.getId(), d.getDocumentId(), d.getDocumentKind(), d.getTitle());
    }
}
