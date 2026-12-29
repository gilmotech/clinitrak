package be.clinitrak.billing.service;

import be.clinitrak.billing.domain.*;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import be.clinitrak.fields.PrintableField;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("Billing — PDF des factures")
class InvoicePdfServiceTest {

    InvoicePdfService pdf = new InvoicePdfService();

    private BillingSettings settings() {
        BillingSettings s = new BillingSettings();
        s.setTenantId("t1");
        s.setSellerName("Cliniques <Test> & Cie");
        s.setSellerAddress("Avenue 1\n1200 Bruxelles");
        s.setSellerVat("BE0123456789");
        s.setSellerIban("BE68 5390 0754 7034");
        s.setVatExemptionNote("Exonération de TVA : art. X du Code de la TVA");
        s.setStructuredCommunication(true);
        return s;
    }

    private Invoice doc(DocumentType type, String vatRate) {
        Invoice i = new Invoice();
        i.setDocType(type);
        i.setInvoiceNumber(type == DocumentType.INVOICE ? "2026-00001" : "NC-2026-00001");
        i.setStatus(InvoiceStatus.ISSUED);
        i.setCustomerName("Promoteur <b>SA</b>");
        i.setCustomerVat("BE0987654321");
        i.setIssueDate(LocalDate.parse("2026-12-24"));
        i.setDueDate(LocalDate.parse("2027-01-23"));
        i.setTotalExclVat(new BigDecimal("1234.50"));
        i.setTotalVat(new BigDecimal("259.25"));
        i.setTotalInclVat(new BigDecimal("1493.75"));
        InvoiceLine l = new InvoiceLine();
        l.setPosition(1);
        l.setDescription("Frais & dossier <script>");
        l.setQuantity(new BigDecimal("1"));
        l.setUnitPrice(new BigDecimal("1234.50"));
        l.setVatRate(new BigDecimal(vatRate));
        l.setLineExcl(new BigDecimal("1234.50"));
        l.setLineVat(new BigDecimal("259.25"));
        i.getLines().add(l);
        return i;
    }

    @Test
    @DisplayName("La communication structurée respecte le contrôle modulo 97")
    void structured() {
        String c = InvoicePdfService.structuredCommunication("2026-00001");
        assertThat(c).matches("\\+\\+\\+\\d{3}/\\d{4}/\\d{5}\\+\\+\\+");
        String digits = c.replaceAll("\\D", "");
        long base = Long.parseLong(digits.substring(0, 10));
        long check = Long.parseLong(digits.substring(10));
        assertThat(check).isEqualTo(base % 97 == 0 ? 97 : base % 97);
        assertThat(digits.substring(0, 10)).isEqualTo("2026000001");
    }

    @Test
    @DisplayName("Le HTML échappe les données saisies et affiche les montants au format belge")
    void escapesAndFormats() {
        String html = pdf.html(doc(DocumentType.INVOICE, "21"), null, settings());
        assertThat(html).contains("Frais &amp; dossier &lt;script&gt;").contains("Promoteur &lt;b&gt;SA&lt;/b&gt;")
            .contains("Cliniques &lt;Test&gt; &amp; Cie").contains("Avenue 1<br/>1200 Bruxelles")
            .contains("1.234,50").contains("1.493,75").contains("IBAN : BE68 5390 0754 7034")
            .contains("Communication : +++").doesNotContain("<script>");
        assertThat(html).doesNotContain("Exonération");   // aucune ligne à 0 %
    }

    @Test
    @DisplayName("Une ligne à 0 % imprime la mention d'exonération du vendeur")
    void exemptionNote() {
        assertThat(pdf.html(doc(DocumentType.INVOICE, "0"), null, settings())).contains("Exonération de TVA");
    }

    @Test
    @DisplayName("Note de crédit : montants négatifs, référence de la facture d'origine, pas de coordonnées de paiement")
    void creditNote() {
        Invoice original = doc(DocumentType.INVOICE, "21");
        Invoice nc = doc(DocumentType.CREDIT_NOTE, "21");
        nc.setNotes("Erreur <de> prix");
        String html = pdf.html(nc, original, settings());
        assertThat(html).contains("Note de crédit NC-2026-00001").contains("Corrige la facture 2026-00001")
            .contains("− 1.493,75").contains("Motif : Erreur &lt;de&gt; prix").doesNotContain("IBAN").doesNotContain("Échéance");
    }

    @Test
    @DisplayName("Le rendu produit un vrai PDF, y compris avec des caractères spéciaux")
    void rendersPdf() {
        byte[] out = pdf.render(doc(DocumentType.INVOICE, "21"), null, settings());
        assertThat(new String(out, 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");
        assertThat(out.length).isGreaterThan(1000);
    }

    @Test
    @DisplayName("Sans champ imprimable, aucun bloc « Informations complémentaires »")
    void noExtraBlockWithoutFields() {
        assertThat(pdf.html(doc(DocumentType.INVOICE, "21"), null, settings(), List.of())).doesNotContain("Informations complémentaires");
        assertThat(pdf.html(doc(DocumentType.INVOICE, "21"), null, settings())).doesNotContain("Informations complémentaires");
    }

    @Test
    @DisplayName("Les champs imprimables forment un bloc distinct, échappé, après les mentions de paiement")
    void extraBlock() {
        var extra = List.of(new PrintableField("N° de commande", "PO-<script>alert(1)</script>"),
            new PrintableField("Remarque & plus", "ligne 1\nligne 2 " + "x".repeat(300)));
        String html = pdf.html(doc(DocumentType.INVOICE, "21"), null, settings(), extra);
        assertThat(html).contains("Informations complémentaires").contains("N° de commande")
            .contains("PO-&lt;script&gt;alert(1)&lt;/script&gt;").contains("Remarque &amp; plus").contains("ligne 1<br/>ligne 2")
            .doesNotContain("<script>");
        assertThat(html.indexOf("Informations complémentaires")).isGreaterThan(html.indexOf("Communication : +++"))
            .isGreaterThan(html.indexOf("Total TTC"));
        byte[] out = pdf.render(doc(DocumentType.INVOICE, "21"), null, settings(), extra);
        assertThat(new String(out, 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");
    }
}
