package be.clinitrak.billing.domain;

/** Nature d'un document de facturation. */
public enum DocumentType {
    /** Facture. */
    INVOICE("%d-%05d"),
    /** Note de crédit : corrige une facture émise, numérotation distincte. */
    CREDIT_NOTE("NC-%d-%05d");

    private final String numberFormat;

    DocumentType(String numberFormat) {
        this.numberFormat = numberFormat;
    }

    /**
     * @param year  année de la date d'émission
     * @param value valeur du compteur
     * @return le numéro de document, par exemple {@code 2026-00001} ou {@code NC-2026-00001}
     */
    public String format(int year, int value) {
        return numberFormat.formatted(year, value);
    }
}
