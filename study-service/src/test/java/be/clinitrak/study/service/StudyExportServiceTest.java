package be.clinitrak.study.service;

import be.clinitrak.fields.CustomFields;
import be.clinitrak.fields.CustomValuesService;
import be.clinitrak.fields.FieldDefinition;
import be.clinitrak.fields.FieldType;
import be.clinitrak.study.domain.entity.ClinicalStudy;
import be.clinitrak.study.domain.enums.StudyStatus;
import be.clinitrak.study.domain.repository.ClinicalStudyRepository;
import be.clinitrak.study.dto.StudySearchCriteria;
import be.clinitrak.study.exception.StudyException;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Tests de {@link StudyExportService} : contenu du .xlsx relu avec POI, sans base ni Spring. */
@ExtendWith(MockitoExtension.class)
@DisplayName("StudyExportService — export Excel")
class StudyExportServiceTest {

    @Mock
    private ClinicalStudyRepository studyRepository;
    @Mock
    private StudyService studyService;
    @Mock
    private CustomFields customFields;
    @Mock
    private CustomValuesService customValues;

    private final Specification<ClinicalStudy> spec = (root, query, cb) -> null;
    private final StudySearchCriteria criteria =
        new StudySearchCriteria(null, null, null, null, null, null, null, null, null, null, null, null, null, null);

    private StudyExportService service() {
        return new StudyExportService(studyRepository, studyService, customFields, customValues);
    }

    private static ClinicalStudy study(String number, String title) {
        ClinicalStudy s = new ClinicalStudy();
        s.setId(UUID.randomUUID());
        s.setStudyNumber(number);
        s.setTitle(title);
        s.setCurrentStatus(StudyStatus.ONGOING);
        s.setTargetEnrollment(40);
        return s;
    }

    private static FieldDefinition def(String key, String label, int order, boolean system, boolean active, boolean sensitive) {
        return new FieldDefinition(UUID.randomUUID(), "t", "STUDY", key, label, null, FieldType.TEXT, false, List.of(), null,
            order, system, active, Set.of(), Set.of(), sensitive, 1, null);
    }

    private Sheet read(byte[] xlsx) throws Exception {
        return new XSSFWorkbook(new ByteArrayInputStream(xlsx)).getSheetAt(0);
    }

    private static String text(Row row, int col) {
        Cell c = row.getCell(col);
        return c == null ? null : c.getStringCellValue();
    }

    @Test
    @DisplayName("colonnes natives + une colonne par champ actif, non système, lisible, dans l'ordre displayOrder")
    void exportsNativeAndReadableCustomColumns() throws Exception {
        ClinicalStudy a = study("ST-1", "Alpha");
        ClinicalStudy b = study("ST-2", "=HYPERLINK(\"http://x\")");
        when(studyService.buildSpecification(criteria)).thenReturn(spec);
        when(studyRepository.count(spec)).thenReturn(2L);
        when(studyRepository.findAll(spec, Sort.by("studyNumber"))).thenReturn(List.of(a, b));

        FieldDefinition second = def("bras", "Bras", 20, false, true, false);
        FieldDefinition first = def("centre", "Centre", 10, false, true, false);
        FieldDefinition system = def("title", "Titre", 5, true, true, false);
        FieldDefinition inactive = def("ancien", "Ancien", 30, false, false, false);
        FieldDefinition hidden = def("sante", "Donnée sensible", 40, false, true, true);
        when(customFields.definitions("STUDY")).thenReturn(List.of(second, system, inactive, hidden, first));
        when(customFields.readableField("STUDY", "bras")).thenReturn(Optional.of(second));
        when(customFields.readableField("STUDY", "centre")).thenReturn(Optional.of(first));
        when(customFields.readableField("STUDY", "sante")).thenReturn(Optional.empty());

        Map<String, Object> va = Map.of("centre", "Bruxelles", "bras", List.of("A", "B"));
        Map<String, Object> vb = Map.of("centre", "-2+3", "sante", "NE DOIT PAS APPARAÎTRE");
        when(customValues.valuesFor(eq("STUDY"), anyCollection())).thenReturn(Map.of(a.getId(), va, b.getId(), vb));

        Sheet sheet = read(service().export(criteria));

        Row header = sheet.getRow(0);
        int last = header.getLastCellNum() - 1;
        assertThat(text(header, 0)).isEqualTo("N° étude");
        assertThat(text(header, last - 1)).isEqualTo("Centre");
        assertThat(text(header, last)).isEqualTo("Bras");
        assertThat(header.getLastCellNum()).isEqualTo((short) 21);   // 19 natives + 2 champs
        assertThat(text(header, 4)).isEqualTo("Titre");

        Row r1 = sheet.getRow(1);
        assertThat(text(r1, 0)).isEqualTo("ST-1");
        assertThat(text(r1, 4)).isEqualTo("Alpha");
        assertThat(text(r1, 7)).isEqualTo("En cours");
        assertThat(r1.getCell(17).getNumericCellValue()).isEqualTo(40d);
        assertThat(text(r1, last - 1)).isEqualTo("Bruxelles");
        assertThat(text(r1, last)).isEqualTo("A; B");

        Row r2 = sheet.getRow(2);
        assertThat(text(r2, 4)).startsWith("'=HYPERLINK");          // formule neutralisée
        assertThat(text(r2, last - 1)).isEqualTo("'-2+3");
        assertThat(r2.getCell(last) == null || r2.getCell(last).getCellType() == org.apache.poi.ss.usermodel.CellType.BLANK).isTrue();                     // valeur absente = cellule vide
        for (Row row : sheet) {
            for (Cell cell : row) {
                if (cell.getCellType() == org.apache.poi.ss.usermodel.CellType.STRING) {
                    assertThat(cell.getStringCellValue()).doesNotContain("NE DOIT PAS");
                }
            }
        }
        verify(customValues, times(1)).valuesFor(eq("STUDY"), anyCollection());
    }

    @Test
    @DisplayName("sans champ configurable lisible : aucun appel valuesFor")
    void noCustomColumns_skipsValuesCall() throws Exception {
        when(studyService.buildSpecification(criteria)).thenReturn(spec);
        when(studyRepository.count(spec)).thenReturn(1L);
        when(studyRepository.findAll(spec, Sort.by("studyNumber"))).thenReturn(List.of(study("ST-1", "A")));
        when(customFields.definitions("STUDY")).thenReturn(List.of());

        Sheet sheet = read(service().export(criteria));

        assertThat(sheet.getRow(0).getLastCellNum()).isEqualTo((short) 19);
        verify(customValues, never()).valuesFor(any(), anyCollection());
    }

    @Test
    @DisplayName("plus de 10 000 lignes : 400, aucune lecture des études")
    void overLimit_isRejected() {
        when(studyService.buildSpecification(criteria)).thenReturn(spec);
        when(studyRepository.count(spec)).thenReturn(10_001L);

        assertThatThrownBy(() -> service().export(criteria))
            .isInstanceOf(StudyException.class)
            .hasMessageContaining("10000")
            .extracting(e -> ((StudyException) e).getStatus().value()).isEqualTo(400);
        verify(studyRepository, never()).findAll(any(Specification.class), any(Sort.class));
    }

    @Test
    @DisplayName("valeurs lues par tranches de 5000 études")
    void valuesAreLoadedInChunks() throws Exception {
        List<ClinicalStudy> many = new ArrayList<>();
        for (int i = 0; i < 5001; i++) {
            many.add(study("ST-" + i, "T"));
        }
        FieldDefinition f = def("centre", "Centre", 10, false, true, false);
        when(studyService.buildSpecification(criteria)).thenReturn(spec);
        when(studyRepository.count(spec)).thenReturn(5001L);
        when(studyRepository.findAll(spec, Sort.by("studyNumber"))).thenReturn(many);
        when(customFields.definitions("STUDY")).thenReturn(List.of(f));
        when(customFields.readableField("STUDY", "centre")).thenReturn(Optional.of(f));
        when(customValues.valuesFor(eq("STUDY"), anyCollection())).thenReturn(Map.of());

        read(service().export(criteria));

        verify(customValues, times(2)).valuesFor(eq("STUDY"), anyCollection());
    }

    @Test
    @DisplayName("neutralize : = + - @ tabulation et retour chariot sont préfixés")
    void neutralizeFormulas() {
        for (String s : List.of("=1+1", "+1", "-1", "@SUM", "\tx", "\rx")) {
            assertThat(StudyExportService.neutralize(s)).startsWith("'");
        }
        assertThat(StudyExportService.neutralize("normal")).isEqualTo("normal");
        assertThat(StudyExportService.neutralize(null)).isEmpty();
    }
}
