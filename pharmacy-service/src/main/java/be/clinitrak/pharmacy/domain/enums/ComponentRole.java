package be.clinitrak.pharmacy.domain.enums;

/** Rôle d'un composant dans une préparation. */
public enum ComponentRole {
    /** Principe actif (souvent le médicament de l'étude). */
    ACTIVE,
    /** Solvant ou diluant. */
    DILUENT,
    /** Excipient. */
    EXCIPIENT,
    /** Autre composant. */
    OTHER
}
