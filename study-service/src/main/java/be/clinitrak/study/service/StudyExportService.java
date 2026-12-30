package be.clinitrak.study.service;

import be.clinitrak.fields.CustomFields;
import be.clinitrak.fields.CustomValuesService;
import be.clinitrak.fields.FieldDefinition;
import be.clinitrak.study.domain.entity.ClinicalStudy;
import be.clinitrak.study.domain.repository.ClinicalStudyRepository;
import be.clinitrak.study.dto.StudySearchCriteria;
import be.clinitrak.study.exception.StudyException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Export Excel (.xlsx) des études cliniques du tenant courant.
 *
 * <p>Mêmes critères et mêmes droits que la liste ({@code GET /api/v1/studies}), filtre par champ configurable compris.
 * Colonnes natives, puis une colonne par champ configurable actif, non système et lisible par l'appelant (ordre
 * {@code displayOrder}, en-tête = libellé). Les valeurs sont lues par un seul appel groupé
 * {@link CustomValuesService#valuesFor} par tranche de {@value CustomValuesService#MAX_EXPORT_IDS} études. Aucune valeur
 * n'est journalisée.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StudyExportService {

    /** Nombre maximal de lignes exportées (400 au-delà : affiner les critères). */
    public static final int MAX_EXPORT_ROWS = 10_000;

    /** Type MIME d'un classeur .xlsx. */
    public static final String XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    private static final String SHEET_NAME = "Études";
    private static final String LIST_SEPARATOR = "; ";
    private static final String FORMULA_PREFIX = "'";

    private record Column(String header, Function<ClinicalStudy, Object> value) {
    }

    private static final List<Column> NATIVE_COLUMNS = List.of(
        new Column("N° étude", ClinicalStudy::getStudyNumber),
        new Column("N° CE", ClinicalStudy::getEthicsNumber),
        new Column("EudraCT", ClinicalStudy::getEudractNumber),
        new Column("CTIS", ClinicalStudy::getCtisNumber),
        new Column("Titre", ClinicalStudy::getTitle),
        new Column("Acronyme", ClinicalStudy::getAcronym),
        new Column("Type d'étude", s -> s.getStudyType() == null ? null : s.getStudyType().name()),
        new Column("Statut", s -> s.getCurrentStatus() == null ? null : s.getCurrentStatus().getLabel()),
        new Column("Type de promoteur", s -> s.getSponsorType() == null ? null : s.getSponsorType().name()),
        new Column("Promoteur", ClinicalStudy::getSponsor),
        new Column("Promoteur CUSL", s -> s.isSponsorCusl() ? "Oui" : "Non"),
        new Column("Investigateur principal", ClinicalStudy::getPrincipalInvestigator),
        new Column("Domaine thérapeutique", ClinicalStudy::getTherapeuticArea),
        new Column("Phase", s -> s.getPhase() == null ? null : s.getPhase().name()),
        new Column("Date de début", ClinicalStudy::getStartDate),
        new Column("Date de fin", ClinicalStudy::getEndDate),
        new Column("Date d'approbation", ClinicalStudy::getApprovalDate),
        new Column("Inclusions cibles", ClinicalStudy::getTargetEnrollment),
        new Column("Inclusions actuelles", ClinicalStudy::getCurrentEnrollment)
    );

    private final ClinicalStudyRepository studyRepository;
    private final StudyService studyService;
    private final CustomFields customFields;
    private final CustomValuesService customValues;

    /**
     * Génère le classeur des études correspondant aux critères.
     *
     * @param criteria critères de la liste (tous optionnels, dont {@code customKey}/{@code customValue})
     * @return contenu du fichier .xlsx
     * @throws StudyException 400 si plus de {@value #MAX_EXPORT_ROWS} études correspondent, ou filtre invalide
     */
    public byte[] export(StudySearchCriteria criteria) {
        var spec = studyService.buildSpecification(criteria);
        long count = studyRepository.count(spec);
        if (count > MAX_EXPORT_ROWS) {
            throw new StudyException("Export limité à " + MAX_EXPORT_ROWS + " études (" + count
                + " correspondent) : affinez les critères");
        }
        List<ClinicalStudy> studies = studyRepository.findAll(spec, Sort.by("studyNumber"));

        List<FieldDefinition> fields = customFields.definitions(StudyService.OBJECT_TYPE).stream()
            .filter(d -> !d.systemField() && d.active()
                && customFields.readableField(StudyService.OBJECT_TYPE, d.fieldKey()).isPresent())
            .sorted(Comparator.comparingInt(FieldDefinition::displayOrder))
            .toList();

        Map<UUID, Map<String, Object>> values = fields.isEmpty() ? Map.of() : loadValues(studies);

        try (SXSSFWorkbook workbook = new SXSSFWorkbook(100); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet(SHEET_NAME);
            CellStyle headerStyle = workbook.createCellStyle();
            Font bold = workbook.createFont();
            bold.setBold(true);
            headerStyle.setFont(bold);

            Row header = sheet.createRow(0);
            int c = 0;
            for (Column col : NATIVE_COLUMNS) {
                setText(header.createCell(c++), col.header(), headerStyle);
            }
            for (FieldDefinition f : fields) {
                setText(header.createCell(c++), f.label() == null || f.label().isBlank() ? f.fieldKey() : f.label(), headerStyle);
            }

            int r = 1;
            for (ClinicalStudy study : studies) {
                Row row = sheet.createRow(r++);
                int i = 0;
                for (Column col : NATIVE_COLUMNS) {
                    setValue(row.createCell(i++), col.value().apply(study));
                }
                Map<String, Object> own = values.getOrDefault(study.getId(), Map.of());
                for (FieldDefinition f : fields) {
                    setValue(row.createCell(i++), own.get(f.fieldKey()));
                }
            }
            workbook.write(out);
            workbook.dispose();
            log.info("Export Excel des études : {} lignes, {} colonnes personnalisées", studies.size(), fields.size());
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Un seul appel groupé par tranche de {@link CustomValuesService#MAX_EXPORT_IDS} études. */
    private Map<UUID, Map<String, Object>> loadValues(List<ClinicalStudy> studies) {
        List<UUID> ids = studies.stream().map(ClinicalStudy::getId).collect(Collectors.toCollection(ArrayList::new));
        Map<UUID, Map<String, Object>> all = new HashMap<>();
        for (int i = 0; i < ids.size(); i += CustomValuesService.MAX_EXPORT_IDS) {
            all.putAll(customValues.valuesFor(StudyService.OBJECT_TYPE,
                ids.subList(i, Math.min(ids.size(), i + CustomValuesService.MAX_EXPORT_IDS))));
        }
        return all;
    }

    private static void setText(Cell cell, String text, CellStyle style) {
        cell.setCellValue(neutralize(text));
        cell.setCellStyle(style);
    }

    /** Écrit une valeur : vide si absente, nombre, ou texte neutralisé ; les listes sont jointes par « ; ». */
    private static void setValue(Cell cell, Object value) {
        if (value == null) {
            return;
        }
        if (value instanceof Number n) {
            cell.setCellValue(n.doubleValue());
        } else if (value instanceof Collection<?> list) {
            cell.setCellValue(neutralize(list.stream().filter(e -> e != null).map(Object::toString)
                .collect(Collectors.joining(LIST_SEPARATOR))));
        } else if (value instanceof LocalDate d) {
            cell.setCellValue(d.toString());
        } else {
            cell.setCellValue(neutralize(value.toString()));
        }
    }

    /**
     * Neutralise l'injection de formule : un texte commençant par {@code = + - @} (ou tabulation / retour chariot) est
     * précédé d'une apostrophe.
     *
     * @param text texte brut
     * @return texte sûr pour une cellule
     */
    static String neutralize(String text) {
        if (text == null || text.isEmpty()) {
            return "";
        }
        char first = text.charAt(0);
        return first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r'
            ? FORMULA_PREFIX + text : text;
    }
}
