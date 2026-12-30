package be.clinitrak.billing.export;

import be.clinitrak.billing.domain.*;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.billing.service.InvoiceExportService;
import be.clinitrak.billing.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DisplayName("Billing — exports comptables")
class InvoiceExportTest {

    InvoiceRepository repo = mock(InvoiceRepository.class);
    InvoiceExportService service = new InvoiceExportService(repo, List.of(new CsvInvoiceExporter(), new JsonInvoiceExporter()));

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private Invoice doc(DocumentType type, String number, String description) {
        Invoice i = new Invoice();
        i.setDocType(type);
        i.setInvoiceNumber(number);
        i.setStatus(InvoiceStatus.ISSUED);
        i.setCustomerName("Promoteur; \"SA\"");
        i.setCurrency("EUR");
        i.setIssueDate(LocalDate.parse("2026-12-24"));
        i.setTotalExclVat(new BigDecimal("100.00"));
        i.setTotalVat(new BigDecimal("21.00"));
        i.setTotalInclVat(new BigDecimal("121.00"));
        InvoiceLine l = new InvoiceLine();
        l.setPosition(1);
        l.setDescription(description);
        l.setQuantity(BigDecimal.ONE);
        l.setUnitPrice(new BigDecimal("100.00"));
        l.setVatRate(new BigDecimal("21"));
        l.setLineExcl(new BigDecimal("100.00"));
        l.setLineVat(new BigDecimal("21.00"));
        i.getLines().add(l);
        return i;
    }

    @Test
    @DisplayName("CSV : en-tête, BOM, séparateur ;, notes de crédit en négatif, factures en positif")
    void csvSigns() {
        String csv = new String(new CsvInvoiceExporter().export(List.of(
            doc(DocumentType.INVOICE, "2026-00001", "Frais"), doc(DocumentType.CREDIT_NOTE, "NC-2026-00001", "Remise"))), StandardCharsets.UTF_8);
        String[] lines = csv.split("\r\n");
        assertThat(lines[0]).startsWith("﻿doc_type;number;status");
        assertThat(lines).hasSize(3);
        assertThat(lines[1]).contains("INVOICE;2026-00001;ISSUED").endsWith("100.00;21.00;121.00");
        assertThat(lines[2]).contains("CREDIT_NOTE;NC-2026-00001").endsWith("-100.00;-21.00;-121.00");
        assertThat(lines[0].split(";")).hasSameSizeAs(lines[1].split(";(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)"));
    }

    @Test
    @DisplayName("CSV : guillemets et séparateurs échappés, formules neutralisées")
    void csvEscaping() {
        String csv = new String(new CsvInvoiceExporter().export(List.of(doc(DocumentType.INVOICE, "2026-00001", "=HYPERLINK(\"x\")"))), StandardCharsets.UTF_8);
        assertThat(csv).contains("\"Promoteur; \"\"SA\"\"\"");
        assertThat(csv).contains("\"'=HYPERLINK(\"\"x\"\")\"");
        assertThat(CsvInvoiceExporter.cell("-1+1")).isEqualTo("'-1+1");
        assertThat(CsvInvoiceExporter.cell(new BigDecimal("-5.00"))).isEqualTo("-5.00");   // un nombre n'est pas une formule
        assertThat(CsvInvoiceExporter.cell(null)).isEmpty();
    }

    @Test
    @DisplayName("JSON : montants positifs, type de document explicite, lignes imbriquées")
    void json() {
        String json = new String(new JsonInvoiceExporter().export(List.of(doc(DocumentType.CREDIT_NOTE, "NC-2026-00001", "Remise"))), StandardCharsets.UTF_8);
        assertThat(json).contains("\"docType\":\"CREDIT_NOTE\"").contains("\"totalExclVat\":100.00").contains("\"lines\":[{")
            .doesNotContain("-100");
    }

    @Test
    @DisplayName("Service : format inconnu = 404, période invalide ou trop longue = 400, tenant obligatoire")
    void validation() {
        TenantContext.set("t1");
        LocalDate d = LocalDate.parse("2026-01-01");
        assertThatThrownBy(() -> service.export("sap", d, d)).satisfies(e ->
            assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
        assertThatThrownBy(() -> service.export("csv", d.plusDays(1), d)).satisfies(e ->
            assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.BAD_REQUEST));
        assertThatThrownBy(() -> service.export("csv", d, d.plusDays(400))).isInstanceOf(BillingException.class);
        assertThatThrownBy(() -> service.export("csv", null, d)).isInstanceOf(BillingException.class);
        TenantContext.clear();
        assertThatThrownBy(() -> service.export("csv", d, d)).satisfies(e ->
            assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
        assertThat(service.formats()).containsExactly("csv", "json");
    }

    @Test
    @DisplayName("Service : une note de crédit reçoit le numéro de la facture corrigée")
    void creditedNumber() {
        TenantContext.set("t1");
        UUID originalId = UUID.randomUUID();
        Invoice original = doc(DocumentType.INVOICE, "2026-00001", "Frais");
        Invoice note = doc(DocumentType.CREDIT_NOTE, "NC-2026-00001", "Remise");
        note.setCreditedInvoiceId(originalId);
        when(repo.findNumberedBetween(any(), any(), any())).thenReturn(List.of(original, note));
        when(repo.findActive(originalId, "t1")).thenReturn(java.util.Optional.of(original));
        var file = service.export("csv", LocalDate.parse("2026-12-01"), LocalDate.parse("2026-12-31"));
        assertThat(file.filename()).isEqualTo("export-facturation-2026-12-01_2026-12-31.csv");
        assertThat(new String(file.content(), StandardCharsets.UTF_8).split("\r\n")[2]).contains(";2026-00001;EUR;");
    }
}
