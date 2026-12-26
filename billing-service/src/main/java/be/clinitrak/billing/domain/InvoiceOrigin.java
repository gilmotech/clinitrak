package be.clinitrak.billing.domain;

/** D'où vient un document de facturation. */
public enum InvoiceOrigin {
    /** Saisi par la comptabilité ou un administrateur. */
    MANUAL,
    /** Généré depuis une échéance de contrat CTC. */
    CONTRACT,
    /** Brouillon saisi par la pharmacie. */
    PHARMACY,
    /** Brouillon saisi par le comité d'éthique. */
    ETHICS
}
