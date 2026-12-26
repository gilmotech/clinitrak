package be.clinitrak.billing.export;

import be.clinitrak.billing.domain.DocumentType;
import be.clinitrak.billing.domain.ExportProfile;
import be.clinitrak.billing.domain.ExportProfileRepository;
import be.clinitrak.billing.domain.Invoice;
import be.clinitrak.billing.domain.InvoiceStatus;
import be.clinitrak.billing.dto.ExportProfileRequest;
import be.clinitrak.billing.dto.ExportProfileRequest.Column;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.billing.service.ExportProfileService;
import be.clinitrak.billing.service.InvoiceCustomColumns;
import be.clinitrak.billing.service.InvoiceExportService;
import be.clinitrak.billing.tenant.TenantContext;
import be.clinitrak.fields.CustomFields;
import be.clinitrak.fields.CustomValuesService;
import be.clinitrak.fields.FieldDefinition;
import be.clinitrak.fields.FieldRules;
import be.clinitrak.fields.FieldType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DisplayName("Billing — colonnes « champ personnalisé » des profils d'export")
class ExportCustomColumnsTest {

    ExportProfileRepository repo = mock(ExportProfileRepository.class);
    InvoiceExportService exports = mock(InvoiceExportService.class);
    CustomFields customFields = mock(CustomFields.class);
    CustomValuesService values = mock(CustomValuesService.class);
    InvoiceCustomColumns columns = new InvoiceCustomColumns(customFields, values);
    ExportProfileService service = new ExportProfileService(repo, exports, columns);

    FieldDefinition po = def("po_number", "N° de commande", false);
    FieldDefinition secret = def("note_rgpd", "Note RGPD", true);

    static FieldDefinition def(String key, String label, boolean sensitive) {
        return new FieldDefinition(UUID.randomUUID(), "t1", "INVOICE", key, label, null, FieldType.TEXT, false, null,
            FieldRules.NONE, 1, false, true, Set.of(), Set.of(), sensitive, 1, null);
    }

    @BeforeEach
    void setUp() {
        TenantContext.set("t1");
        when(repo.save(any())).thenAnswer(i -> i.getArgument(0));
        when(customFields.definitions("INVOICE")).thenReturn(List.of(po, secret));
        when(customFields.readableField(eq("INVOICE"), any())).thenAnswer(i -> List.of(po, secret).stream()
            .filter(d -> d.fieldKey().equals(i.getArgument(1))).findFirst());
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private static Invoice doc(UUID id, String number) {
        Invoice i = new Invoice();
        i.setId(id);
        i.setDocType(DocumentType.INVOICE);
        i.setInvoiceNumber(number);
        i.setStatus(InvoiceStatus.ISSUED);
        return i;
    }

    private ExportProfile profile(String... codes) {
        var created = service.create(new ExportProfileRequest("P", null, "csv", "DOCUMENT", ";", ".", false,
            java.util.Arrays.stream(codes).map(c -> new Column(c, null)).toList()));
        ExportProfile p = new ExportProfile();
        p.setName("P");
        p.setFormat("csv");
        p.setGranularity("DOCUMENT");
        p.setDelimiter(";");
        p.setDecimalSeparator(".");
        p.setColumnsJson(new tools.jackson.databind.json.JsonMapper().writeValueAsString(created.columns()));
        when(repo.findActive(any(), eq("t1"))).thenReturn(Optional.of(p));
        return p;
    }

    @Test
    @DisplayName("colonne présente : valeur exportée, absente : cellule vide, ordre et échappement conservés")
    void presentAndAbsent() {
        UUID a = UUID.randomUUID(), b = UUID.randomUUID();
        profile("custom:po_number", "number");
        when(exports.documents(any(), any())).thenReturn(List.of(doc(a, "1"), doc(b, "2")));
        when(values.valuesFor(eq("INVOICE"), any())).thenReturn(Map.of(a, Map.of("po_number", "=PO;1")));
        String csv = new String(service.run(UUID.randomUUID(), LocalDate.now(), LocalDate.now()).content(), StandardCharsets.UTF_8);
        String[] lines = csv.split("\r\n");
        assertThat(lines[0]).isEqualTo("﻿N° de commande;Numéro");     // en-tête = libellé du champ, ordre du profil
        assertThat(lines[1]).isEqualTo("\"'=PO;1\";1");                    // formule neutralisée puis guillemets
        assertThat(lines[2]).isEqualTo(";2");                              // absente : cellule vide
    }

    @Test
    @DisplayName("champ inconnu ou illisible : 400 à la création")
    void unknownFieldRejected() {
        assertThatThrownBy(() -> profile("custom:inconnu")).isInstanceOfSatisfying(BillingException.class,
            e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST));
        assertThatThrownBy(() -> profile("custom:")).isInstanceOf(BillingException.class);
    }

    @Test
    @DisplayName("envoi automatique : champ sensible jamais exporté ; exécution manuelle : filtrage par rôles de l'appelant")
    void sensitiveExcludedWhenAutomatic() {
        UUID a = UUID.randomUUID();
        profile("custom:po_number", "custom:note_rgpd");
        when(exports.documents(any(), any())).thenReturn(List.of(doc(a, "1")));
        when(values.valuesFor(eq("INVOICE"), any())).thenReturn(Map.of(a, Map.of("po_number", "PO-1", "note_rgpd", "secret")));
        String auto = new String(service.run(UUID.randomUUID(), LocalDate.now(), LocalDate.now(), true).content(), StandardCharsets.UTF_8);
        assertThat(auto).contains("PO-1").doesNotContain("secret");
        String manual = new String(service.run(UUID.randomUUID(), LocalDate.now(), LocalDate.now(), false).content(), StandardCharsets.UTF_8);
        assertThat(manual).contains("PO-1").contains("secret");   // valuesFor a déjà filtré par rôles : ici l'appelant est admin
    }

    @Test
    @DisplayName("un seul appel groupé valuesFor par export, jamais par ligne ; aucun appel sans colonne personnalisée")
    void singleGroupedCall() {
        List<Invoice> docs = new java.util.ArrayList<>();
        for (int i = 0; i < 50; i++) {
            docs.add(doc(UUID.randomUUID(), "N" + i));
        }
        profile("custom:po_number", "number");
        when(exports.documents(any(), any())).thenReturn(docs);
        when(values.valuesFor(eq("INVOICE"), any())).thenReturn(Map.of());
        service.run(UUID.randomUUID(), LocalDate.now(), LocalDate.now());
        verify(values, times(1)).valuesFor(eq("INVOICE"), any());

        profile("number");
        service.run(UUID.randomUUID(), LocalDate.now(), LocalDate.now());
        verify(values, times(1)).valuesFor(eq("INVOICE"), any());   // inchangé
    }
}
