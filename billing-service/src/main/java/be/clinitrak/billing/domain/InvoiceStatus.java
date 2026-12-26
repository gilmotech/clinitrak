package be.clinitrak.billing.domain;

/** Cycle de vie d'une facture. {@code PAID} et {@code CANCELLED} sont finaux. */
public enum InvoiceStatus {
    /** Modifiable, sans numéro. */
    DRAFT,
    /** Émise : numérotée et figée. */
    ISSUED,
    /** Payée. */
    PAID,
    /** Annulée (un brouillon annulé reste sans numéro ; une facture émise garde son numéro). */
    CANCELLED
}
