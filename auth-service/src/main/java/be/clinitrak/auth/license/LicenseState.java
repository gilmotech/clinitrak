package be.clinitrak.auth.license;

/** État d'une licence à une date donnée. */
public enum LicenseState {
    /** Aucune licence chargée. */
    MISSING,
    /** Pas encore commencée. */
    NOT_STARTED,
    /** Valide. */
    ACTIVE,
    /** Expirée, fonctionnement normal pendant la période de grâce (alertes). */
    GRACE,
    /** Période de lecture seule : aucune écriture, export possible. */
    READ_ONLY,
    /** Fin de lecture seule : modules refusés. */
    EXPIRED
}
