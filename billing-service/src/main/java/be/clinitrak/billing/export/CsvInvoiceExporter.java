package be.clinitrak.billing.export;

import be.clinitrak.billing.domain.DocumentType;
import be.clinitrak.billing.domain.Invoice;
import be.clinitrak.billing.domain.InvoiceLine;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * Export CSV plat, une ligne par ligne de document, prêt pour un import comptable (SAP, Excel…) : séparateur {@code ;},
 * décimale {@code .}, UTF-8 avec BOM, en-tête. Les montants des <b>notes de crédit sont négatifs</b> (le type est dans
 * {@code doc_type}). Les textes saisis qui commenceraient par {@code = + - @} sont préfixés d'une apostrophe pour
 * neutraliser les formules (injection CSV).
 */
@Component
public class CsvInvoiceExporter implements InvoiceExporter {

    /** Colonnes, dans l'ordre. */
    static final String HEADER = String.join(";", "doc_type", "number", "status", "issue_date", "due_date", "paid_at",
        "customer_name", "customer_vat", "study_id", "contract_id", "credited_invoice_number", "currency", "line",
        "description", "quantity", "unit_price", "vat_rate", "line_excl_vat", "line_vat", "total_excl_vat", "total_vat",
        "total_incl_vat");

    @Override
    public String format() {
        return "csv";
    }

    @Override
    public String contentType() {
        return "text/csv; charset=UTF-8";
    }

    @Override
    public String extension() {
        return "csv";
    }

    @Override
    public byte[] export(List<Invoice> documents) {
        StringBuilder out = new StringBuilder("\uFEFF").append(HEADER).append("\r\n");
        for (Invoice d : documents) {
            BigDecimal sign = d.getDocType() == DocumentType.CREDIT_NOTE ? BigDecimal.ONE.negate() : BigDecimal.ONE;
            for (InvoiceLine l : d.getLines()) {
                row(out, d.getDocType().name(), d.getInvoiceNumber(), d.getStatus().name(), d.getIssueDate(), d.getDueDate(),
                    d.getPaidAt(), d.getCustomerName(), d.getCustomerVat(), d.getStudyId(), d.getContractId(), d.getCreditedInvoiceNumber(),
                    d.getCurrency(), l.getPosition(), l.getDescription(), l.getQuantity(), l.getUnitPrice(), l.getVatRate(),
                    l.getLineExcl().multiply(sign), l.getLineVat().multiply(sign), d.getTotalExclVat().multiply(sign),
                    d.getTotalVat().multiply(sign), d.getTotalInclVat().multiply(sign));
            }
        }
        return out.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static void row(StringBuilder out, Object... cells) {
        for (int i = 0; i < cells.length; i++) {
            if (i > 0) {
                out.append(';');
            }
            out.append(cell(cells[i]));
        }
        out.append("\r\n");
    }

    /** Valeur d'une cellule : nombres bruts, textes protégés et entre guillemets si besoin. */
    static String cell(Object v) {
        if (v == null) {
            return "";
        }
        if (v instanceof BigDecimal b) {
            return b.toPlainString();
        }
        String s = v.toString();
        if (v instanceof CharSequence && !s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0) {
            s = "'" + s;
        }
        if (s.contains(";") || s.contains("\"") || s.contains("\n") || s.contains("\r")) {
            s = "\"" + s.replace("\"", "\"\"") + "\"";
        }
        return s;
    }
}
