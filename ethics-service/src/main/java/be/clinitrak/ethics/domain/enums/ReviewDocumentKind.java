package be.clinitrak.ethics.domain.enums;

/** Nature d'un document rattaché à un avis */
public enum ReviewDocumentKind {

    /** Demande initiale. */
    INITIAL_REQUEST,
    /** Amendement. */
    AMENDMENT,
    /** Protocole. */
    PROTOCOL,
    /** Autre pièce. */
    OTHER
}
