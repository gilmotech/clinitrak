package be.clinitrak.ethics.domain.entity;

import be.clinitrak.ethics.domain.enums.*;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

/** Référence d'un document de document-service rattaché à un avis. */
@Getter
@Setter
@Entity
@Table(name = "review_documents")
public class ReviewDocument extends BaseEntity {

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "review_id", nullable = false)
    private UUID reviewId;

    /** Identifiant du document dans document-service (aucune copie ici). */
    @Column(name = "document_id", nullable = false)
    private UUID documentId;

    @Enumerated(EnumType.STRING)
    @Column(name = "document_kind", nullable = false, length = 30)
    private ReviewDocumentKind documentKind;

    @Column(name = "title", nullable = false)
    private String title;
}
