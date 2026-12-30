package be.clinitrak.pharmacy.domain.enums;

/** Provenance d'une entrée du catalogue. */
public enum CatalogSource {
    /** Saisie à la main par la pharmacie. */
    MANUAL,
    /** Importée depuis un fichier CSV/XLSX. */
    IMPORT,
    /** Synchronisée depuis une base officielle (à brancher, voir docs/api/pharmacy-service.md). */
    OFFICIAL
}
