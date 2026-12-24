package be.clinitrak.pharmacy.domain.enums;

/** Nature d'une entrée du catalogue de médicaments. */
public enum CatalogKind {
    /** Spécialité ou médicament commercialisé. */
    MEDICINAL_PRODUCT,
    /** Substance active. */
    ACTIVE_SUBSTANCE,
    /** Solvant ou diluant (NaCl 0,9 %, glucose 5 %, eau PPI…). */
    DILUENT,
    /** Excipient. */
    EXCIPIENT
}
