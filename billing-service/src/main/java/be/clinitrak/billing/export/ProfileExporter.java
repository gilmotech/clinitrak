package be.clinitrak.billing.export;

import be.clinitrak.billing.domain.DocumentType;
import be.clinitrak.billing.domain.Invoice;
import be.clinitrak.billing.domain.InvoiceLine;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Produit un fichier à partir d'un profil : colonnes choisies et ordonnées, en-têtes personnalisés, format csv ou json, une
 * ligne par ligne de facture ou par document. Fonction pure (aucun accès base), donc testable seule.
 */
public final class ProfileExporter {

    /** Une colonne retenue et son en-tête. */
    public record Col(ExportColumn column, String header) {
    }

    /**
     * Réglages d'un export.
     *
     * @param json               vrai pour json, faux pour csv
     * @param lines              vrai : une ligne par ligne de facture ; faux : une par document
     * @param delimiter          séparateur de colonnes (csv)
     * @param decimalSeparator   séparateur décimal (csv)
     * @param creditNoteNegative montants des notes de crédit en négatif
     * @param columns            colonnes dans l'ordre
     */
    public record Spec(boolean json, boolean lines, String delimiter, String decimalSeparator, boolean creditNoteNegative, List<Col> columns) {
    }

    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    private ProfileExporter() {
    }

    /**
     * @param spec      réglages
     * @param documents documents à exporter
     * @return le contenu du fichier (UTF-8, avec BOM pour le csv)
     */
    public static byte[] render(Spec spec, List<Invoice> documents) {
        List<List<Object>> rows = new ArrayList<>();
        for (Invoice d : documents) {
            boolean negate = spec.creditNoteNegative() && d.getDocType() == DocumentType.CREDIT_NOTE;
            if (spec.lines()) {
                for (InvoiceLine l : d.getLines()) {
                    rows.add(row(spec, d, l, negate));
                }
            } else {
                rows.add(row(spec, d, null, negate));
            }
        }
        return spec.json() ? json(spec, rows) : csv(spec, rows);
    }

    private static List<Object> row(Spec spec, Invoice d, InvoiceLine l, boolean negate) {
        List<Object> cells = new ArrayList<>();
        for (Col c : spec.columns()) {
            Object v = c.column().value(d, l);
            cells.add(negate && c.column().money() ? ExportColumn.negate(v) : v);
        }
        return cells;
    }

    private static byte[] json(Spec spec, List<List<Object>> rows) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (List<Object> r : rows) {
            Map<String, Object> m = new LinkedHashMap<>();
            for (int i = 0; i < spec.columns().size(); i++) {
                m.put(spec.columns().get(i).header(), r.get(i));
            }
            out.add(m);
        }
        return MAPPER.writeValueAsBytes(Map.of("rows", out));
    }

    private static byte[] csv(Spec spec, List<List<Object>> rows) {
        StringBuilder out = new StringBuilder("\uFEFF");
        for (int i = 0; i < spec.columns().size(); i++) {
            if (i > 0) {
                out.append(spec.delimiter());
            }
            out.append(text(spec.columns().get(i).header(), spec.delimiter()));
        }
        out.append("\r\n");
        for (List<Object> r : rows) {
            for (int i = 0; i < r.size(); i++) {
                if (i > 0) {
                    out.append(spec.delimiter());
                }
                out.append(cell(r.get(i), spec));
            }
            out.append("\r\n");
        }
        return out.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static String cell(Object v, Spec spec) {
        if (v == null) {
            return "";
        }
        if (v instanceof BigDecimal b) {
            return b.toPlainString().replace(".", spec.decimalSeparator());   // un nombre n'est pas une formule : pas d'apostrophe
        }
        if (v instanceof Number n) {
            return n.toString();
        }
        return text(v.toString(), spec.delimiter());
    }

    /** Texte protégé : formules neutralisées (apostrophe), entouré de guillemets s'il contient le séparateur, un guillemet ou un saut de ligne. */
    static String text(String s, String delimiter) {
        if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0) {
            s = "'" + s;
        }
        if (s.contains(delimiter) || s.contains("\"") || s.contains("\n") || s.contains("\r")) {
            s = "\"" + s.replace("\"", "\"\"") + "\"";
        }
        return s;
    }
}
