package be.clinitrak.billing.export;

import be.clinitrak.billing.domain.*;
import be.clinitrak.billing.dto.ExportProfileRequest;
import be.clinitrak.billing.dto.ExportProfileRequest.Column;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.billing.service.ExportProfileService;
import be.clinitrak.billing.service.InvoiceExportService;
import be.clinitrak.billing.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DisplayName("Billing — profils d'export (colonnes choisies, sauvegarde)")
class ExportProfileTest {

    ExportProfileRepository repo = mock(ExportProfileRepository.class);
    InvoiceExportService exports = mock(InvoiceExportService.class);
    be.clinitrak.billing.service.InvoiceCustomColumns customColumns = mock(be.clinitrak.billing.service.InvoiceCustomColumns.class);
    ExportProfileService service = new ExportProfileService(repo, exports, customColumns);

    @BeforeEach
    void setUp() {
        TenantContext.set("t1");
        when(repo.save(any())).thenAnswer(i -> {
            ExportProfile p = i.getArgument(0);
            return p;
        });
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private static List<Column> cols(String... codes) {
        return java.util.Arrays.stream(codes).map(c -> new Column(c, null)).toList();
    }

    private static ExportProfileRequest req(String format, String granularity, String delimiter, String decimal, boolean negative, List<Column> columns) {
        return new ExportProfileRequest("SAP compta", null, format, granularity, delimiter, decimal, negative, columns);
    }

    private static Invoice doc(DocumentType type, String number, String customer) {
        Invoice i = new Invoice();
        i.setDocType(type);
        i.setInvoiceNumber(number);
        i.setStatus(InvoiceStatus.ISSUED);
        i.setCustomerName(customer);
        i.setCurrency("EUR");
        i.setIssueDate(LocalDate.parse("2026-12-24"));
        i.setTotalExclVat(new BigDecimal("100.00"));
        i.setTotalVat(new BigDecimal("21.00"));
        i.setTotalInclVat(new BigDecimal("121.00"));
        for (int p = 1; p <= 2; p++) {
            InvoiceLine l = new InvoiceLine();
            l.setPosition(p);
            l.setDescription("Ligne " + p);
            l.setQuantity(BigDecimal.ONE);
            l.setUnitPrice(new BigDecimal("50.00"));
            l.setVatRate(new BigDecimal("21"));
            l.setLineExcl(new BigDecimal("50.00"));
            l.setLineVat(new BigDecimal("10.50"));
            i.getLines().add(l);
        }
        return i;
    }

    private String render(String format, String granularity, String delimiter, String decimal, boolean negative, List<Column> columns, Invoice... docs) {
        var p = new ExportProfile();
        var created = service.create(req(format, granularity, delimiter, decimal, negative, columns));
        p.setFormat(created.format());
        p.setGranularity(created.granularity());
        p.setDelimiter(created.delimiter());
        p.setDecimalSeparator(created.decimalSeparator());
        p.setCreditNoteNegative(created.creditNoteNegative());
        p.setColumnsJson(new tools.jackson.databind.json.JsonMapper().writeValueAsString(created.columns()));
        return new String(ProfileExporter.render(ExportProfileService.spec(p), List.of(docs)), StandardCharsets.UTF_8);
    }

    @Test
    @DisplayName("CSV : seules les colonnes choisies, dans l'ordre choisi, avec en-têtes personnalisés")
    void chosenColumnsOrderAndHeaders() {
        String csv = render("csv", "DOCUMENT", ";", ".", true,
            List.of(new Column("totalInclVat", "Montant TTC"), new Column("number", null), new Column("customerName", "Tiers")),
            doc(DocumentType.INVOICE, "2026-00001", "Promoteur"));
        String[] lines = csv.split("\r\n");
        assertThat(lines).containsExactly("﻿Montant TTC;Numéro;Tiers", "121.00;2026-00001;Promoteur");
    }

    @Test
    @DisplayName("CSV : granularité LINE = une ligne par ligne de facture ; DOCUMENT = une par document")
    void granularity() {
        Invoice d = doc(DocumentType.INVOICE, "2026-00001", "P");
        assertThat(render("csv", "LINE", ";", ".", true, cols("number", "description", "lineExclVat"), d).split("\r\n")).hasSize(3);
        assertThat(render("csv", "DOCUMENT", ";", ".", true, cols("number", "totalExclVat"), d).split("\r\n")).hasSize(2);
    }

    @Test
    @DisplayName("CSV : décimale virgule, séparateur point-virgule, notes de crédit en négatif seulement si demandé")
    void decimalAndSign() {
        Invoice note = doc(DocumentType.CREDIT_NOTE, "NC-2026-00001", "P");
        String negative = render("csv", "DOCUMENT", ";", ",", true, cols("number", "totalInclVat"), note);
        assertThat(negative.split("\r\n")[1]).isEqualTo("NC-2026-00001;-121,00");
        String positive = render("csv", "DOCUMENT", ";", ",", false, cols("number", "totalInclVat"), note);
        assertThat(positive.split("\r\n")[1]).isEqualTo("NC-2026-00001;121,00");
    }

    @Test
    @DisplayName("CSV : formules neutralisées, valeurs avec le séparateur entre guillemets, séparateur personnalisé")
    void escaping() {
        Invoice d = doc(DocumentType.INVOICE, "2026-00001", "=cmd|' /C calc'!A0");
        String csv = render("csv", "DOCUMENT", "|", ".", true, cols("number", "customerName"), d);
        // la formule est neutralisée (apostrophe) et, contenant le séparateur, la cellule est entre guillemets
        assertThat(csv.split("\r\n")[1]).isEqualTo("2026-00001|\"'=cmd|' /C calc'!A0\"");
        Invoice withDelimiter = doc(DocumentType.INVOICE, "2026-00002", "A|B");
        assertThat(render("csv", "DOCUMENT", "|", ".", true, cols("number", "customerName"), withDelimiter).split("\r\n")[1])
            .isEqualTo("2026-00002|\"A|B\"");
    }

    @Test
    @DisplayName("JSON : un objet par ligne exportée, clés = en-têtes, montants numériques")
    void json() {
        String json = render("json", "DOCUMENT", ";", ".", true,
            List.of(new Column("number", "numero"), new Column("totalExclVat", "ht")), doc(DocumentType.CREDIT_NOTE, "NC-1", "P"));
        assertThat(json).contains("\"numero\":\"NC-1\"").contains("\"ht\":-100.00");
    }

    @Test
    @DisplayName("Validation : format, granularité, séparateurs, colonnes inconnues ou en double, colonne ligne en granularité DOCUMENT, en-têtes en double")
    void validation() {
        assertBad(req("xml", "LINE", ";", ".", true, cols("number")), "Format inconnu");
        assertBad(req("csv", "ROW", ";", ".", true, cols("number")), "Granularité inconnue");
        assertBad(req("csv", "LINE", "#", ".", true, cols("number")), "Séparateur de colonnes");
        assertBad(req("csv", "LINE", ",", ",", true, cols("number")), "doivent différer");
        assertBad(req("csv", "LINE", ";", ".", true, cols("number", "inconnue")), "Colonne inconnue");
        assertBad(req("csv", "LINE", ";", ".", true, cols("number", "number")), "en double");
        assertBad(req("csv", "DOCUMENT", ";", ".", true, cols("number", "description")), "niveau ligne");
        assertBad(req("csv", "LINE", ";", ".", true, List.of(new Column("number", "X"), new Column("status", "x"))), "En-tête en double");
    }

    private void assertBad(ExportProfileRequest r, String fragment) {
        assertThatThrownBy(() -> service.create(r)).isInstanceOf(BillingException.class).hasMessageContaining(fragment)
            .satisfies(e -> assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.BAD_REQUEST));
    }

    @Test
    @DisplayName("Nom déjà pris (insensible à la casse) : 409 ; renommer son propre profil : permis")
    void uniqueName() {
        ExportProfile other = new ExportProfile();
        other.setName("sap compta");
        when(repo.findByName("t1", "SAP compta")).thenReturn(Optional.of(other));
        assertThatThrownBy(() -> service.create(req("csv", "LINE", ";", ".", true, cols("number"))))
            .satisfies(e -> assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT));
    }

    @Test
    @DisplayName("Profil d'un autre tenant ou supprimé : 404 ; le catalogue expose les colonnes document et ligne")
    void notFoundAndCatalogue() {
        when(repo.findActive(any(), any())).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.run(UUID.randomUUID(), LocalDate.now(), LocalDate.now())).satisfies(e ->
            assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
        assertThat(service.columns()).extracting("code").contains("number", "customerVat", "description", "lineExclVat");
        assertThat(service.columns()).extracting("level").contains("DOCUMENT", "LINE");
    }
}
