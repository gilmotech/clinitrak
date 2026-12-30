package be.clinitrak.ethics.service;

import be.clinitrak.ethics.domain.entity.EthicsReview;
import be.clinitrak.ethics.domain.enums.ReviewDecision;
import be.clinitrak.ethics.domain.enums.ReviewType;
import be.clinitrak.ethics.domain.repository.EthicsReviewRepository;
import be.clinitrak.ethics.exception.EthicsException;
import be.clinitrak.ethics.tenant.TenantContext;
import be.clinitrak.fields.CustomFields;
import be.clinitrak.fields.CustomValuesService;
import be.clinitrak.fields.FieldDefinition;
import be.clinitrak.fields.FieldRules;
import be.clinitrak.fields.FieldType;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.Sort;

import java.io.ByteArrayInputStream;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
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
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Tests sans base du classeur Excel des avis CE et de son service : le .xlsx produit est relu avec POI. */
class EthicsReviewExportTest {

    private static final UUID TENANT = UUID.randomUUID();

    private final EthicsReviewRepository repo = mock(EthicsReviewRepository.class);
    private final CustomFields fields = mock(CustomFields.class);
    private final CustomValuesService values = mock(CustomValuesService.class);
    private final EthicsReviewExportService service = new EthicsReviewExportService(repo, fields, values);

    @BeforeEach
    void tenant() {
        TenantContext.setTenantId(TENANT.toString());
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private static FieldDefinition def(String key, String label, int order, boolean system, boolean active, boolean sensitive) {
        return new FieldDefinition(UUID.randomUUID(), "t", "ETHICS_REVIEW", key, label, null, FieldType.TEXT, false,
            List.of(), FieldRules.NONE, order, system, active, Set.of(), Set.of(), sensitive, 1, null);
    }

    private static EthicsReview review(String number, String comments) {
        EthicsReview r = new EthicsReview();
        r.setId(UUID.randomUUID());
        r.setEthicsNumber(number);
        r.setStudyId(UUID.randomUUID());
        r.setReviewType(ReviewType.AMENDMENT);
        r.setSubmissionDate(LocalDate.of(2026, 3, 1));
        r.setDecision(ReviewDecision.APPROVED);
        r.setComments(comments);
        return r;
    }

    private static Sheet sheet(byte[] xlsx) throws Exception {
        return new XSSFWorkbook(new ByteArrayInputStream(xlsx)).getSheetAt(0);
    }

    private static String str(Row row, int c) {
        Cell cell = row.getCell(c);
        return cell == null ? null : cell.getStringCellValue();
    }

    @Test
    void workbook_hasNativeAndCustomColumns_withNeutralisedFormulas() throws Exception {
        EthicsReview a = review("2026/0001", "=HYPERLINK(\"http://x\")");
        EthicsReview b = review("2026/0002", "ok");
        FieldDefinition code = def("code", "Code interne", 1, false, true, false);
        FieldDefinition tags = def("tags", "=Étiquettes", 2, false, true, false);
        FieldDefinition amount = def("amount", "Montant", 3, false, true, false);
        FieldDefinition flag = def("flag", "Urgent", 4, false, true, false);
        Map<UUID, Map<String, Object>> vals = new HashMap<>();
        vals.put(a.getId(), Map.of("code", "+cmd", "tags", List.of("x", "y"), "amount", 12.5, "flag", true));

        Sheet s = sheet(EthicsReviewWorkbook.build(List.of(a, b), List.of(code, tags, amount, flag), vals));

        Row h = s.getRow(0);
        assertThat(str(h, 0)).isEqualTo("N° CE");
        int n = EthicsReviewWorkbook.NATIVE_HEADERS.size();
        assertThat(str(h, n)).isEqualTo("Code interne");
        assertThat(str(h, n + 1)).isEqualTo("'=Étiquettes");
        Row r1 = s.getRow(1);
        assertThat(str(r1, 0)).isEqualTo("2026/0001");
        assertThat(str(r1, 2)).isEqualTo("Amendement");
        assertThat(str(r1, 5)).isEqualTo("Approuvé");
        assertThat(str(r1, 9)).startsWith("'=");
        assertThat(str(r1, n)).isEqualTo("'+cmd");
        assertThat(str(r1, n + 1)).isEqualTo("x; y");
        assertThat(r1.getCell(n + 2).getCellType()).isEqualTo(CellType.NUMERIC);
        assertThat(r1.getCell(n + 2).getNumericCellValue()).isEqualTo(12.5);
        assertThat(str(r1, n + 3)).isEqualTo("Oui");
        // second avis sans valeur : cellules vides
        Row r2 = s.getRow(2);
        assertThat(r2.getCell(n)).isNull();
        assertThat(r2.getCell(n + 3)).isNull();
    }

    @Test
    void export_usesOnlyActiveNonSystemReadableFields_inDisplayOrder_withOneGroupedCall() throws Exception {
        EthicsReview a = review("2026/0001", "c");
        when(repo.countByTenantIdAndDeletedFalse(TENANT)).thenReturn(1L);
        when(repo.findByTenantIdAndDeletedFalse(eq(TENANT), any(Sort.class))).thenReturn(List.of(a));
        FieldDefinition late = def("late", "Tard", 9, false, true, false);
        FieldDefinition early = def("early", "Tôt", 1, false, true, false);
        FieldDefinition system = def("sys", "Système", 0, true, true, false);
        FieldDefinition inactive = def("off", "Inactif", 2, false, false, false);
        FieldDefinition secret = def("secret", "Secret", 3, false, true, true);
        when(fields.definitions("ETHICS_REVIEW")).thenReturn(List.of(late, system, inactive, secret, early));
        when(fields.readableField(eq("ETHICS_REVIEW"), any())).thenAnswer(inv -> {
            String k = inv.getArgument(1);
            return k.equals("secret") ? Optional.empty()
                : Optional.of(def(k, k, 0, false, true, false));
        });
        when(values.valuesFor(eq("ETHICS_REVIEW"), any())).thenReturn(
            Map.of(a.getId(), Map.of("early", "E", "late", "L", "secret", "S")));

        Sheet s = sheet(service.export());

        int n = EthicsReviewWorkbook.NATIVE_HEADERS.size();
        assertThat(s.getRow(0).getLastCellNum()).isEqualTo((short) (n + 2));
        assertThat(str(s.getRow(0), n)).isEqualTo("Tôt");
        assertThat(str(s.getRow(0), n + 1)).isEqualTo("Tard");
        assertThat(str(s.getRow(1), n)).isEqualTo("E");
        assertThat(str(s.getRow(1), n + 1)).isEqualTo("L");
        verify(values, times(1)).valuesFor(eq("ETHICS_REVIEW"), any());
        ArgumentCaptor<Sort> sort = ArgumentCaptor.forClass(Sort.class);
        verify(repo).findByTenantIdAndDeletedFalse(eq(TENANT), sort.capture());
        assertThat(sort.getValue().getOrderFor("submissionDate")).isNotNull();
    }

    @Test
    void export_chunksValueLookups_by5000() {
        List<EthicsReview> many = new ArrayList<>();
        for (int i = 0; i < 6000; i++) {
            EthicsReview r = new EthicsReview();
            r.setId(UUID.randomUUID());
            many.add(r);
        }
        when(repo.countByTenantIdAndDeletedFalse(TENANT)).thenReturn(6000L);
        when(repo.findByTenantIdAndDeletedFalse(eq(TENANT), any(Sort.class))).thenReturn(many);
        FieldDefinition code = def("code", "Code", 1, false, true, false);
        when(fields.definitions("ETHICS_REVIEW")).thenReturn(List.of(code));
        when(fields.readableField(eq("ETHICS_REVIEW"), any())).thenReturn(Optional.of(code));
        when(values.valuesFor(eq("ETHICS_REVIEW"), any())).thenReturn(Map.of());

        service.export();

        verify(values, times(2)).valuesFor(eq("ETHICS_REVIEW"), any());
    }

    @Test
    void export_noFields_skipsValueLookup() throws Exception {
        when(repo.countByTenantIdAndDeletedFalse(TENANT)).thenReturn(1L);
        when(repo.findByTenantIdAndDeletedFalse(eq(TENANT), any(Sort.class))).thenReturn(List.of(review("2026/0001", null)));
        when(fields.definitions("ETHICS_REVIEW")).thenReturn(List.of());

        Sheet s = sheet(service.export());

        assertThat(s.getRow(0).getLastCellNum()).isEqualTo((short) EthicsReviewWorkbook.NATIVE_HEADERS.size());
        verify(values, never()).valuesFor(any(), any());
    }

    @Test
    void export_overLimit_isRejectedWith400() {
        when(repo.countByTenantIdAndDeletedFalse(TENANT)).thenReturn(10_001L);

        assertThatThrownBy(service::export)
            .isInstanceOfSatisfying(EthicsException.class,
                e -> assertThat(e.getStatus().value()).isEqualTo(400));
        verify(repo, never()).findByTenantIdAndDeletedFalse(any(), any(Sort.class));
    }

    @Test
    void export_withoutTenant_isRejected() {
        TenantContext.clear();
        assertThatThrownBy(service::export).isInstanceOf(EthicsException.class);
    }
}
