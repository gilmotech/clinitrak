package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.entity.SponsorCUSLStudy;
import be.clinitrak.ctc.domain.enums.RegulatoryStatus;
import be.clinitrak.ctc.domain.repository.SponsorCUSLStudyRepository;
import be.clinitrak.ctc.exception.CtcException;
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
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Sort;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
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

/** Tests sans base du classeur Excel des dossiers CTC et de son service : le .xlsx produit est relu avec POI. */
class SponsorStudyExportTest {

    private static final String TENANT = "tenant-1";

    private final SponsorCUSLStudyRepository repo = mock(SponsorCUSLStudyRepository.class);
    private final CustomFields fields = mock(CustomFields.class);
    private final CustomValuesService values = mock(CustomValuesService.class);
    private final SponsorStudyExportService service = new SponsorStudyExportService(repo, fields, values);

    private static FieldDefinition def(String key, String label, int order, boolean system, boolean active, boolean sensitive) {
        return new FieldDefinition(UUID.randomUUID(), "t", "CTC_STUDY", key, label, null, FieldType.TEXT, false,
            List.of(), FieldRules.NONE, order, system, active, Set.of(), Set.of(), sensitive, 1, null);
    }

    private static SponsorCUSLStudy study(String studyId) {
        SponsorCUSLStudy s = new SponsorCUSLStudy();
        s.setId(UUID.randomUUID());
        s.setStudyId(studyId);
        s.setProjectManagerId("pm-1");
        s.setCraIds(new ArrayList<>(List.of("cra-1", "cra-2")));
        s.setBudgetTotal(new BigDecimal("1000.50"));
        s.setBudgetSpent(new BigDecimal("200"));
        s.setRegulatoryStatus(RegulatoryStatus.ONGOING);
        return s;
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
        SponsorCUSLStudy a = study("=SUM(A1)");
        SponsorCUSLStudy b = study("S-2");
        FieldDefinition code = def("code", "@Code", 1, false, true, false);
        FieldDefinition tags = def("tags", "Étiquettes", 2, false, true, false);
        FieldDefinition amount = def("amount", "Montant", 3, false, true, false);
        Map<UUID, Map<String, Object>> vals = new HashMap<>();
        vals.put(a.getId(), Map.of("code", "-1+1", "tags", List.of("x", "y"), "amount", 7));

        Sheet s = sheet(SponsorStudyWorkbook.build(List.of(a, b), List.of(code, tags, amount), vals));

        int n = SponsorStudyWorkbook.NATIVE_HEADERS.size();
        assertThat(str(s.getRow(0), 0)).isEqualTo("Étude");
        assertThat(str(s.getRow(0), n)).isEqualTo("'@Code");
        Row r1 = s.getRow(1);
        assertThat(str(r1, 0)).isEqualTo("'=SUM(A1)");
        assertThat(str(r1, 2)).isEqualTo("cra-1; cra-2");
        assertThat(r1.getCell(3).getCellType()).isEqualTo(CellType.NUMERIC);
        assertThat(r1.getCell(3).getNumericCellValue()).isEqualTo(1000.5);
        assertThat(str(r1, 5)).isEqualTo("En cours");
        assertThat(str(r1, n)).isEqualTo("'-1+1");
        assertThat(str(r1, n + 1)).isEqualTo("x; y");
        assertThat(r1.getCell(n + 2).getNumericCellValue()).isEqualTo(7.0);
        assertThat(s.getRow(2).getCell(n)).isNull();
    }

    @Test
    void export_usesOnlyActiveNonSystemReadableFields_inDisplayOrder_withOneGroupedCall() throws Exception {
        SponsorCUSLStudy a = study("S-1");
        when(repo.countByTenantIdAndDeletedFalse(TENANT)).thenReturn(1L);
        when(repo.findByTenantIdAndDeletedFalse(eq(TENANT), any(Sort.class))).thenReturn(List.of(a));
        FieldDefinition late = def("late", "Tard", 9, false, true, false);
        FieldDefinition early = def("early", "Tôt", 1, false, true, false);
        FieldDefinition system = def("sys", "Système", 0, true, true, false);
        FieldDefinition inactive = def("off", "Inactif", 2, false, false, false);
        FieldDefinition secret = def("secret", "Secret", 3, false, true, true);
        when(fields.definitions("CTC_STUDY")).thenReturn(List.of(late, system, inactive, secret, early));
        when(fields.readableField(eq("CTC_STUDY"), any())).thenAnswer(inv -> {
            String k = inv.getArgument(1);
            return k.equals("secret") ? Optional.empty() : Optional.of(def(k, k, 0, false, true, false));
        });
        when(values.valuesFor(eq("CTC_STUDY"), any())).thenReturn(
            Map.of(a.getId(), Map.of("early", "E", "late", "L", "secret", "S")));

        Sheet s = sheet(service.export(TENANT));

        int n = SponsorStudyWorkbook.NATIVE_HEADERS.size();
        assertThat(s.getRow(0).getLastCellNum()).isEqualTo((short) (n + 2));
        assertThat(str(s.getRow(0), n)).isEqualTo("Tôt");
        assertThat(str(s.getRow(0), n + 1)).isEqualTo("Tard");
        assertThat(str(s.getRow(1), n)).isEqualTo("E");
        assertThat(str(s.getRow(1), n + 1)).isEqualTo("L");
        verify(values, times(1)).valuesFor(eq("CTC_STUDY"), any());
    }

    @Test
    void export_chunksValueLookups_by5000() {
        List<SponsorCUSLStudy> many = new ArrayList<>();
        for (int i = 0; i < 5001; i++) {
            SponsorCUSLStudy x = new SponsorCUSLStudy();
            x.setId(UUID.randomUUID());
            many.add(x);
        }
        when(repo.countByTenantIdAndDeletedFalse(TENANT)).thenReturn(5001L);
        when(repo.findByTenantIdAndDeletedFalse(eq(TENANT), any(Sort.class))).thenReturn(many);
        FieldDefinition code = def("code", "Code", 1, false, true, false);
        when(fields.definitions("CTC_STUDY")).thenReturn(List.of(code));
        when(fields.readableField(eq("CTC_STUDY"), any())).thenReturn(Optional.of(code));
        when(values.valuesFor(eq("CTC_STUDY"), any())).thenReturn(Map.of());

        service.export(TENANT);

        verify(values, times(2)).valuesFor(eq("CTC_STUDY"), any());
    }

    @Test
    void export_noFields_skipsValueLookup() throws Exception {
        when(repo.countByTenantIdAndDeletedFalse(TENANT)).thenReturn(1L);
        when(repo.findByTenantIdAndDeletedFalse(eq(TENANT), any(Sort.class))).thenReturn(List.of(study("S-1")));
        when(fields.definitions("CTC_STUDY")).thenReturn(List.of());

        Sheet s = sheet(service.export(TENANT));

        assertThat(s.getRow(0).getLastCellNum()).isEqualTo((short) SponsorStudyWorkbook.NATIVE_HEADERS.size());
        verify(values, never()).valuesFor(any(), any());
    }

    @Test
    void export_overLimit_isRejectedWith400() {
        when(repo.countByTenantIdAndDeletedFalse(TENANT)).thenReturn(10_001L);

        assertThatThrownBy(() -> service.export(TENANT))
            .isInstanceOfSatisfying(CtcException.class,
                e -> assertThat(e.getHttpStatus().value()).isEqualTo(400));
        verify(repo, never()).findByTenantIdAndDeletedFalse(any(), any(Sort.class));
    }

    @Test
    void export_withoutTenant_isRejected() {
        assertThatThrownBy(() -> service.export(" ")).isInstanceOf(CtcException.class);
    }
}
