package be.clinitrak.billing.export;

import be.clinitrak.billing.domain.Invoice;
import be.clinitrak.billing.domain.InvoiceLine;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.Map;
import java.util.function.BiFunction;
import java.util.stream.Collectors;

/**
 * Catalogue des colonnes exportables d'une facture ou d'une note de crédit. Chaque colonne a un code stable (utilisé dans les
 * profils sauvegardés : ne jamais le renommer), un libellé, un niveau ({@link Level#DOCUMENT} ou {@link Level#LINE}) et un type.
 * Les colonnes {@link #money} changent de signe pour les notes de crédit quand le profil le demande.
 */
public enum ExportColumn {

    DOC_TYPE("docType", "Type de document", Level.DOCUMENT, Kind.TEXT, false, (d, l) -> d.getDocType().name()),
    NUMBER("number", "Numéro", Level.DOCUMENT, Kind.TEXT, false, (d, l) -> d.getInvoiceNumber()),
    STATUS("status", "Statut", Level.DOCUMENT, Kind.TEXT, false, (d, l) -> d.getStatus().name()),
    ORIGIN("origin", "Origine", Level.DOCUMENT, Kind.TEXT, false, (d, l) -> d.getOrigin().name()),
    ISSUE_DATE("issueDate", "Date d'émission", Level.DOCUMENT, Kind.DATE, false, (d, l) -> d.getIssueDate()),
    DUE_DATE("dueDate", "Échéance de paiement", Level.DOCUMENT, Kind.DATE, false, (d, l) -> d.getDueDate()),
    PAID_AT("paidAt", "Date de paiement", Level.DOCUMENT, Kind.DATE, false, (d, l) -> d.getPaidAt()),
    CUSTOMER_NAME("customerName", "Client", Level.DOCUMENT, Kind.TEXT, false, (d, l) -> d.getCustomerName()),
    CUSTOMER_VAT("customerVat", "N° de TVA du client", Level.DOCUMENT, Kind.TEXT, false, (d, l) -> d.getCustomerVat()),
    CUSTOMER_ADDRESS("customerAddress", "Adresse du client", Level.DOCUMENT, Kind.TEXT, false, (d, l) -> d.getCustomerAddress()),
    STUDY_ID("studyId", "Étude", Level.DOCUMENT, Kind.TEXT, false, (d, l) -> d.getStudyId()),
    CONTRACT_ID("contractId", "Contrat", Level.DOCUMENT, Kind.TEXT, false, (d, l) -> d.getContractId()),
    CREDITED_NUMBER("creditedInvoiceNumber", "Facture corrigée (notes de crédit)", Level.DOCUMENT, Kind.TEXT, false,
        (d, l) -> d.getCreditedInvoiceNumber()),
    CURRENCY("currency", "Devise", Level.DOCUMENT, Kind.TEXT, false, (d, l) -> d.getCurrency()),
    NOTES("notes", "Notes", Level.DOCUMENT, Kind.TEXT, false, (d, l) -> d.getNotes()),
    TOTAL_EXCL("totalExclVat", "Total HT", Level.DOCUMENT, Kind.NUMBER, true, (d, l) -> d.getTotalExclVat()),
    TOTAL_VAT("totalVat", "Total TVA", Level.DOCUMENT, Kind.NUMBER, true, (d, l) -> d.getTotalVat()),
    TOTAL_INCL("totalInclVat", "Total TTC", Level.DOCUMENT, Kind.NUMBER, true, (d, l) -> d.getTotalInclVat()),
    LINE_NO("line", "N° de ligne", Level.LINE, Kind.NUMBER, false, (d, l) -> l.getPosition()),
    DESCRIPTION("description", "Description de la ligne", Level.LINE, Kind.TEXT, false, (d, l) -> l.getDescription()),
    QUANTITY("quantity", "Quantité", Level.LINE, Kind.NUMBER, false, (d, l) -> l.getQuantity()),
    UNIT_PRICE("unitPrice", "Prix unitaire HT", Level.LINE, Kind.NUMBER, false, (d, l) -> l.getUnitPrice()),
    VAT_RATE("vatRate", "Taux de TVA (%)", Level.LINE, Kind.NUMBER, false, (d, l) -> l.getVatRate()),
    LINE_EXCL("lineExclVat", "Montant HT de la ligne", Level.LINE, Kind.NUMBER, true, (d, l) -> l.getLineExcl()),
    LINE_VAT("lineVat", "TVA de la ligne", Level.LINE, Kind.NUMBER, true, (d, l) -> l.getLineVat());

    /** Niveau d'une colonne : une valeur par document, ou une par ligne de facture. */
    public enum Level { DOCUMENT, LINE }

    /** Nature de la valeur. */
    public enum Kind { TEXT, NUMBER, DATE }

    private static final Map<String, ExportColumn> BY_CODE =
        Arrays.stream(values()).collect(Collectors.toMap(ExportColumn::code, c -> c));

    private final String code;
    private final String label;
    private final Level level;
    private final Kind kind;
    private final boolean money;
    private final BiFunction<Invoice, InvoiceLine, Object> extractor;

    ExportColumn(String code, String label, Level level, Kind kind, boolean money, BiFunction<Invoice, InvoiceLine, Object> extractor) {
        this.code = code;
        this.label = label;
        this.level = level;
        this.kind = kind;
        this.money = money;
        this.extractor = extractor;
    }

    /** @return code stable, utilisé dans les profils */
    public String code() {
        return code;
    }

    /** @return libellé affiché à l'utilisateur */
    public String label() {
        return label;
    }

    /** @return niveau (document ou ligne) */
    public Level level() {
        return level;
    }

    /** @return nature de la valeur */
    public Kind kind() {
        return kind;
    }

    /** @return vrai si la colonne est un montant dont le signe suit le type de document */
    public boolean money() {
        return money;
    }

    /**
     * @param code code de colonne
     * @return la colonne, ou null si inconnue
     */
    public static ExportColumn byCode(String code) {
        return code == null ? null : BY_CODE.get(code);
    }

    /**
     * @param document document
     * @param line     ligne (ignorée pour une colonne de niveau document ; peut être null)
     * @return la valeur brute (texte, date, nombre), jamais transformée
     */
    public Object value(Invoice document, InvoiceLine line) {
        return extractor.apply(document, line);
    }

    /**
     * @param value valeur d'une colonne monétaire
     * @return la valeur opposée
     */
    public static BigDecimal negate(Object value) {
        return value instanceof BigDecimal b ? b.negate() : null;
    }
}
