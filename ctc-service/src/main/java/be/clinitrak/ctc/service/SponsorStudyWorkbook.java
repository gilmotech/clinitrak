package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.entity.SponsorCUSLStudy;
import be.clinitrak.fields.FieldDefinition;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Construction du classeur Excel (.xlsx) des dossiers CTC : colonnes natives, puis une colonne par champ configurable
 * transmis. Classe sans accès aux données ni au contexte de sécurité : l'appelant décide quels champs sont exportables
 * (actifs, non système, lisibles) et fournit les valeurs. Aucune valeur n'est journalisée.
 */
public final class SponsorStudyWorkbook {

    /** Nom de la feuille. */
    public static final String SHEET_NAME = "Dossiers CTC";

    /** Séparateur des valeurs multiples d'un champ configurable (et des CRA). */
    public static final String LIST_SEPARATOR = "; ";

    /** En-têtes des colonnes natives, dans l'ordre. */
    public static final List<String> NATIVE_HEADERS = List.of(
        "Étude", "Chef de projet", "CRA", "Budget total (EUR)", "Budget dépensé (EUR)", "Statut réglementaire", "Créé le");

    private SponsorStudyWorkbook() {
    }

    /**
     * Produit le classeur.
     *
     * @param studies     dossiers à exporter, dans l'ordre voulu
     * @param definitions champs configurables à ajouter en colonnes (déjà filtrés et triés par l'appelant)
     * @param values      valeurs par dossier ; un dossier ou une clé absents donnent une cellule vide
     * @return octets du fichier .xlsx
     */
    public static byte[] build(List<SponsorCUSLStudy> studies, List<FieldDefinition> definitions,
                               Map<UUID, Map<String, Object>> values) {
        SXSSFWorkbook wb = new SXSSFWorkbook(200);
        try {
            Sheet sheet = wb.createSheet(SHEET_NAME);
            Font bold = wb.createFont();
            bold.setBold(true);
            CellStyle head = wb.createCellStyle();
            head.setFont(bold);

            List<String> headers = new ArrayList<>(NATIVE_HEADERS);
            definitions.forEach(d -> headers.add(d.label()));
            Row hr = sheet.createRow(0);
            for (int c = 0; c < headers.size(); c++) {
                Cell cell = hr.createCell(c);
                cell.setCellValue(safe(headers.get(c)));
                cell.setCellStyle(head);
            }
            int r = 1;
            for (SponsorCUSLStudy s : studies) {
                Row row = sheet.createRow(r++);
                int c = 0;
                text(row, c++, s.getStudyId());
                text(row, c++, s.getProjectManagerId());
                text(row, c++, s.getCraIds() == null ? null : String.join(LIST_SEPARATOR, s.getCraIds()));
                number(row, c++, s.getBudgetTotal() == null ? null : s.getBudgetTotal().doubleValue());
                number(row, c++, s.getBudgetSpent() == null ? null : s.getBudgetSpent().doubleValue());
                text(row, c++, s.getRegulatoryStatus() == null ? null : s.getRegulatoryStatus().getLabel());
                text(row, c++, s.getCreatedAt() == null ? null : s.getCreatedAt().toString());
                Map<String, Object> mine = values.getOrDefault(s.getId(), Map.of());
                for (FieldDefinition d : definitions) {
                    custom(row, c++, mine.get(d.fieldKey()));
                }
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException("Génération du classeur impossible", e);
        } finally {
            wb.dispose();
        }
    }

    private static void number(Row row, int col, Double value) {
        if (value != null) {
            row.createCell(col).setCellValue(value);
        }
    }

    private static void text(Row row, int col, String value) {
        if (value != null && !value.isEmpty()) {
            row.createCell(col).setCellValue(safe(value));
        }
    }

    private static void custom(Row row, int col, Object value) {
        if (value == null) {
            return;
        }
        if (value instanceof Number n) {
            row.createCell(col).setCellValue(n.doubleValue());
        } else if (value instanceof Boolean b) {
            row.createCell(col).setCellValue(b ? "Oui" : "Non");
        } else if (value instanceof Collection<?> list) {
            StringBuilder sb = new StringBuilder();
            for (Object o : list) {
                if (o != null) {
                    if (!sb.isEmpty()) {
                        sb.append(LIST_SEPARATOR);
                    }
                    sb.append(o);
                }
            }
            text(row, col, sb.toString());
        } else {
            text(row, col, value.toString());
        }
    }

    /**
     * Neutralise l'injection de formule : une chaîne qui commence par {@code =}, {@code +}, {@code -}, {@code @}, une
     * tabulation ou un retour chariot est préfixée d'une apostrophe.
     *
     * @param s texte brut
     * @return texte sûr pour une cellule
     */
    static String safe(String s) {
        if (s == null || s.isEmpty()) {
            return s;
        }
        char c = s.charAt(0);
        return (c == '=' || c == '+' || c == '-' || c == '@' || c == '\t' || c == '\r') ? "'" + s : s;
    }
}
