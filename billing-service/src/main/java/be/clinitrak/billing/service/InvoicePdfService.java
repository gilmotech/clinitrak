package be.clinitrak.billing.service;

import be.clinitrak.billing.domain.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.xhtmlrenderer.pdf.ITextRenderer;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.fields.PrintableField;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

/**
 * Rendu PDF d'une facture ou d'une note de crédit (Flying Saucer). Les mentions suivent l'usage belge (identité du
 * vendeur et du client avec numéros de TVA, numéro et date, lignes avec taux et montants de TVA, totaux, échéance,
 * coordonnées bancaires) ; <b>le contenu exact est à valider par la comptabilité</b>. Toute donnée saisie est échappée.
 */
@Service
public class InvoicePdfService {

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    /**
     * Rend le PDF sans champ configurable.
     *
     * @param doc      facture ou note de crédit émise
     * @param original facture d'origine (notes de crédit) ou null
     * @param s        paramètres du vendeur
     * @return le PDF
     */
    public byte[] render(Invoice doc, Invoice original, BillingSettings s) {
        return render(doc, original, s, List.of());
    }

    /**
     * Rend le PDF avec, le cas échéant, le bloc « Informations complémentaires ».
     *
     * @param doc      facture ou note de crédit émise
     * @param original facture d'origine (notes de crédit) ou null
     * @param s        paramètres du vendeur
     * @param extra    champs configurables imprimables (déjà filtrés : actifs, imprimables, non sensibles, lisibles) ; vide = pas de bloc
     * @return le PDF
     */
    public byte[] render(Invoice doc, Invoice original, BillingSettings s, List<PrintableField> extra) {
        String html = html(doc, original, s, extra);
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            ITextRenderer renderer = new ITextRenderer();
            renderer.setDocumentFromString(html);
            renderer.layout();
            renderer.createPDF(out);
            return out.toByteArray();
        } catch (Exception e) {
            throw new BillingException("Génération du PDF impossible", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    /** XHTML du document (visible pour les tests). */
    String html(Invoice d, Invoice original, BillingSettings s) {
        return html(d, original, s, List.of());
    }

    /**
     * XHTML du document avec le bloc « Informations complémentaires » (visible pour les tests). Ce bloc suit les lignes et
     * totaux, est distinct des mentions légales (qui ne sont ni modifiées ni déplacées) et n'est rendu que s'il y a au moins
     * un champ ; libellés et valeurs sont échappés, les retours à la ligne conservés, les mots trop longs coupés.
     */
    String html(Invoice d, Invoice original, BillingSettings s, List<PrintableField> extra) {
        boolean credit = d.getDocType() == DocumentType.CREDIT_NOTE;
        String sign = credit ? "− " : "";
        StringBuilder h = new StringBuilder();
        h.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?><!DOCTYPE html PUBLIC \"-//W3C//DTD XHTML 1.0 Strict//EN\" ")
            .append("\"http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd\"><html xmlns=\"http://www.w3.org/1999/xhtml\"><head>")
            .append("<meta http-equiv=\"Content-Type\" content=\"text/html; charset=UTF-8\"/><style>")
            .append("body{font-family:Helvetica,Arial,sans-serif;font-size:10pt;color:#111}")
            .append("h1{font-size:18pt;margin:0 0 6pt 0}table{width:100%;border-collapse:collapse}")
            .append("th{background:#eee;text-align:left;padding:4pt;border-bottom:1pt solid #999}")
            .append("td{padding:4pt;border-bottom:0.5pt solid #ddd}.r{text-align:right}.small{font-size:8pt;color:#555}")
            .append(".extra{margin-top:10pt;table-layout:fixed}.extra th{width:30%;background:none;border:none;padding:2pt 4pt 2pt 0;vertical-align:top}")
            .append(".extra td{border:none;padding:2pt 0;word-wrap:break-word;overflow-wrap:break-word}")
            .append(".box{width:48%;vertical-align:top}.tot td{border:none;padding:2pt 4pt}")
            .append("</style></head><body>");
        h.append("<h1>").append(credit ? "Note de crédit" : "Facture").append(" ").append(e(d.getInvoiceNumber())).append("</h1>");
        h.append("<p>Date : ").append(d.getIssueDate().format(DATE));
        if (!credit && d.getDueDate() != null) {
            h.append(" &#160;·&#160; Échéance : ").append(d.getDueDate().format(DATE));
        }
        h.append("</p>");
        if (credit && original != null) {
            h.append("<p>Corrige la facture ").append(e(original.getInvoiceNumber())).append(" du ")
                .append(original.getIssueDate().format(DATE)).append(".</p>");
        }
        h.append("<table><tr><td class=\"box\"><b>Vendeur</b><br/>").append(e(s.getSellerName())).append("<br/>")
            .append(nl(s.getSellerAddress())).append("<br/>TVA : ").append(e(s.getSellerVat())).append("</td>")
            .append("<td class=\"box\"><b>Client</b><br/>").append(e(d.getCustomerName())).append("<br/>")
            .append(d.getCustomerAddress() == null ? "" : nl(d.getCustomerAddress()) + "<br/>")
            .append(d.getCustomerVat() == null ? "" : "TVA : " + e(d.getCustomerVat())).append("</td></tr></table>");
        if (d.getStudyId() != null) {
            h.append("<p class=\"small\">Étude : ").append(e(d.getStudyId())).append("</p>");
        }
        h.append("<table><tr><th>Description</th><th class=\"r\">Qté</th><th class=\"r\">Prix unit. HT</th>")
            .append("<th class=\"r\">TVA</th><th class=\"r\">Total HT</th></tr>");
        boolean zeroVat = false;
        for (InvoiceLine l : d.getLines()) {
            zeroVat |= l.getVatRate().signum() == 0;
            h.append("<tr><td>").append(e(l.getDescription())).append("</td><td class=\"r\">").append(num(l.getQuantity(), 3))
                .append("</td><td class=\"r\">").append(money(l.getUnitPrice())).append("</td><td class=\"r\">")
                .append(num(l.getVatRate(), 2)).append(" %</td><td class=\"r\">").append(sign).append(money(l.getLineExcl()))
                .append("</td></tr>");
        }
        h.append("</table><table class=\"tot\" style=\"width:50%;margin-left:50%;margin-top:8pt\">")
            .append("<tr><td>Total HT</td><td class=\"r\">").append(sign).append(money(d.getTotalExclVat())).append(" ").append(e(d.getCurrency())).append("</td></tr>")
            .append("<tr><td>TVA</td><td class=\"r\">").append(sign).append(money(d.getTotalVat())).append(" ").append(e(d.getCurrency())).append("</td></tr>")
            .append("<tr><td><b>Total TTC</b></td><td class=\"r\"><b>").append(sign).append(money(d.getTotalInclVat())).append(" ")
            .append(e(d.getCurrency())).append("</b></td></tr></table>");
        if (zeroVat && s.getVatExemptionNote() != null) {
            h.append("<p class=\"small\">").append(e(s.getVatExemptionNote())).append("</p>");
        }
        if (credit && d.getNotes() != null) {
            h.append("<p>Motif : ").append(e(d.getNotes())).append("</p>");
        } else if (d.getNotes() != null) {
            h.append("<p>").append(nl(d.getNotes())).append("</p>");
        }
        if (!credit) {
            h.append("<p>");
            if (s.getPaymentTerms() != null) {
                h.append(e(s.getPaymentTerms())).append("<br/>");
            }
            if (s.getSellerIban() != null) {
                h.append("IBAN : ").append(e(s.getSellerIban()))
                    .append(s.getSellerBic() == null ? "" : " &#160; BIC : " + e(s.getSellerBic())).append("<br/>");
            }
            if (s.isStructuredCommunication()) {
                h.append("Communication : ").append(structuredCommunication(d.getInvoiceNumber()));
            }
            h.append("</p>");
        }
        if (extra != null && !extra.isEmpty()) {
            h.append("<h2 style=\"font-size:11pt;margin:12pt 0 2pt 0\">Informations complémentaires</h2><table class=\"extra\">");
            for (PrintableField f : extra) {
                h.append("<tr><th>").append(e(f.label())).append("</th><td>").append(nl(f.value())).append("</td></tr>");
            }
            h.append("</table>");
        }
        if (s.getFooterNote() != null) {
            h.append("<p class=\"small\">").append(e(s.getFooterNote())).append("</p>");
        }
        return h.append("</body></html>").toString();
    }

    /**
     * Communication structurée belge dérivée du numéro {@code AAAA-NNNNN} : 10 chiffres (année + numéro sur 6 chiffres)
     * suivis de 2 chiffres de contrôle (reste modulo 97, 97 si le reste est nul), au format {@code +++xxx/xxxx/xxxxx+++}.
     *
     * @param invoiceNumber numéro de facture
     * @return la communication structurée
     */
    static String structuredCommunication(String invoiceNumber) {
        String[] p = invoiceNumber.split("-");
        String base = "%04d%06d".formatted(Integer.parseInt(p[0]), Integer.parseInt(p[1]));
        long n = Long.parseLong(base);
        long check = n % 97 == 0 ? 97 : n % 97;
        String all = base + "%02d".formatted(check);
        return "+++" + all.substring(0, 3) + "/" + all.substring(3, 7) + "/" + all.substring(7) + "+++";
    }

    private static String money(BigDecimal v) {
        return num(v, 2);
    }

    private static String num(BigDecimal v, int scale) {
        DecimalFormat f = new DecimalFormat(scale == 3 ? "#,##0.###" : "#,##0.00", DecimalFormatSymbols.getInstance(Locale.ROOT));
        DecimalFormatSymbols sy = f.getDecimalFormatSymbols();
        sy.setGroupingSeparator('.');
        sy.setDecimalSeparator(',');
        f.setDecimalFormatSymbols(sy);
        return f.format(v);
    }

    /** Échappement XML de toute donnée saisie. */
    static String e(String v) {
        if (v == null) {
            return "";
        }
        return v.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;");
    }

    private static String nl(String v) {
        return e(v).replace("\r\n", "\n").replace("\n", "<br/>");
    }
}
