package be.clinitrak.pharmacy.service;

import be.clinitrak.pharmacy.domain.entity.CatalogItem;
import be.clinitrak.pharmacy.domain.enums.CatalogKind;
import be.clinitrak.pharmacy.domain.enums.CatalogSource;
import be.clinitrak.pharmacy.domain.enums.DrugForm;
import be.clinitrak.pharmacy.domain.repository.CatalogItemRepository;
import be.clinitrak.pharmacy.dto.CatalogImportResult;
import be.clinitrak.pharmacy.dto.CatalogItemRequest;
import be.clinitrak.pharmacy.dto.CatalogItemResponse;
import be.clinitrak.pharmacy.exception.PharmacyException;
import be.clinitrak.pharmacy.exception.PharmacyNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

/**
 * Catalogue de médicaments et produits de référence, géré par la pharmacie du tenant.
 *
 * <p>Les entrées partagées ({@code tenantId} null) et celles issues d'une base officielle
 * ({@link CatalogSource#OFFICIAL}) sont en lecture seule : une synchronisation les écraserait.
 * Une entrée n'est jamais supprimée physiquement ; on la désactive, et les médicaments déjà créés
 * à partir d'elle gardent leur référence.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class CatalogService {

    private final CatalogItemRepository repository;

    /**
     * Liste les entrées visibles du tenant (les siennes et les partagées).
     *
     * @param tenantId        tenant courant
     * @param query           filtre texte sur nom, DCI ou code ATC (optionnel)
     * @param includeInactive inclure les entrées désactivées
     * @return entrées triées par nom
     */
    @Transactional(readOnly = true)
    public List<CatalogItemResponse> search(String tenantId, String query, boolean includeInactive) {
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        return repository.findVisible(tenantId).stream()
            .filter(c -> includeInactive || c.isActive())
            .filter(c -> q.isEmpty() || contains(c.getName(), q) || contains(c.getInn(), q) || contains(c.getAtcCode(), q))
            .map(CatalogItemResponse::from)
            .toList();
    }

    /**
     * Ajoute une entrée propre au tenant.
     *
     * @param request  données de l'entrée
     * @param tenantId tenant courant
     * @return entrée créée
     * @throws PharmacyException 409 si une entrée de même nom, dosage et forme existe déjà
     */
    public CatalogItemResponse create(CatalogItemRequest request, String tenantId) {
        assertNotDuplicate(request.name(), request.dosage(), request.form(), tenantId, null);
        CatalogItem item = new CatalogItem();
        item.setTenantId(tenantId);
        item.setSource(CatalogSource.MANUAL);
        apply(item, request);
        item.setActive(request.active() == null || request.active());
        return CatalogItemResponse.from(repository.save(item));
    }

    /**
     * Modifie une entrée propre au tenant.
     *
     * @param id       identifiant
     * @param request  nouvelles valeurs
     * @param tenantId tenant courant
     * @return entrée modifiée
     * @throws PharmacyException 409 si l'entrée est partagée ou officielle (lecture seule) ou en doublon
     */
    public CatalogItemResponse update(UUID id, CatalogItemRequest request, String tenantId) {
        CatalogItem item = editable(id, tenantId);
        assertNotDuplicate(request.name(), request.dosage(), request.form(), tenantId, id);
        apply(item, request);
        if (request.active() != null) {
            item.setActive(request.active());
        }
        return CatalogItemResponse.from(repository.save(item));
    }

    /**
     * Désactive une entrée propre au tenant : elle n'est plus proposée, mais les médicaments existants
     * qui la référencent ne changent pas.
     *
     * @param id       identifiant
     * @param tenantId tenant courant
     */
    public void deactivate(UUID id, String tenantId) {
        CatalogItem item = editable(id, tenantId);
        item.setActive(false);
        repository.save(item);
    }

    /**
     * Importe des entrées depuis un fichier CSV ou XLSX. Colonnes (ligne 0 = en-tête) : nom, DCI, code ATC,
     * dosage, forme, fabricant, conservation, nature, identifiant source (optionnel). Une ligne dont
     * l'identifiant source — ou à défaut le trio nom/dosage/forme — existe déjà met l'entrée à jour.
     *
     * @param file     fichier CSV ou XLSX
     * @param tenantId tenant courant
     * @return bilan de l'import
     */
    public CatalogImportResult importFile(MultipartFile file, String tenantId) {
        int created = 0;
        int updated = 0;
        int failed = 0;
        List<String> errors = new ArrayList<>();
        try (InputStream is = file.getInputStream(); Workbook workbook = WorkbookFactory.create(is)) {
            Sheet sheet = workbook.getSheetAt(0);
            List<CatalogItem> existing = new ArrayList<>(repository.findVisible(tenantId));
            for (Row row : sheet) {
                if (row.getRowNum() == 0) {
                    continue;
                }
                try {
                    String name = text(row, 0);
                    if (name.isBlank()) {
                        throw new IllegalArgumentException("nom obligatoire");
                    }
                    DrugForm form = text(row, 4).isBlank() ? null : DrugForm.valueOf(text(row, 4).toUpperCase(Locale.ROOT));
                    CatalogKind kind = CatalogKind.valueOf(text(row, 7).toUpperCase(Locale.ROOT));
                    String sourceId = text(row, 8).isBlank() ? null : text(row, 8);
                    String dosage = blankToNull(text(row, 3));

                    CatalogItem item = existing.stream()
                        .filter(c -> tenantId.equals(c.getTenantId()))
                        .filter(c -> sourceId != null
                            ? sourceId.equals(c.getSourceId())
                            : sameIdentity(c, name, dosage, form))
                        .findFirst().orElse(null);
                    boolean isNew = item == null;
                    if (isNew) {
                        item = new CatalogItem();
                        item.setTenantId(tenantId);
                        existing.add(item);
                    } else if (item.getSource() == CatalogSource.OFFICIAL) {
                        throw new IllegalArgumentException("entrée officielle en lecture seule");
                    }
                    item.setName(name);
                    item.setInn(blankToNull(text(row, 1)));
                    item.setAtcCode(blankToNull(text(row, 2)));
                    item.setDosage(dosage);
                    item.setForm(form);
                    item.setManufacturer(blankToNull(text(row, 5)));
                    item.setStorageConditions(blankToNull(text(row, 6)));
                    item.setKind(kind);
                    item.setSource(CatalogSource.IMPORT);
                    item.setSourceId(sourceId);
                    repository.save(item);
                    if (isNew) {
                        created++;
                    } else {
                        updated++;
                    }
                } catch (Exception e) {
                    failed++;
                    errors.add("Ligne " + (row.getRowNum() + 1) + " : " + e.getMessage());
                }
            }
        } catch (Exception e) {
            errors.add("Erreur lecture fichier : " + e.getMessage());
        }
        log.info("Import catalogue : {} créées, {} mises à jour, {} en erreur (tenant: {})", created, updated, failed, tenantId);
        return new CatalogImportResult(created, updated, failed, errors);
    }

    /**
     * Entrée du catalogue visible du tenant, active.
     *
     * @param id       identifiant
     * @param tenantId tenant courant
     * @return entrée
     * @throws PharmacyNotFoundException si introuvable
     * @throws PharmacyException         409 si désactivée
     */
    @Transactional(readOnly = true)
    public CatalogItem requireUsable(UUID id, String tenantId) {
        CatalogItem item = repository.findVisibleById(id, tenantId)
            .orElseThrow(() -> new PharmacyNotFoundException("CatalogItem", id));
        if (!item.isActive()) {
            throw new PharmacyException("Entrée du catalogue désactivée : " + item.getName(), HttpStatus.CONFLICT);
        }
        return item;
    }

    private CatalogItem editable(UUID id, String tenantId) {
        CatalogItem item = repository.findVisibleById(id, tenantId)
            .orElseThrow(() -> new PharmacyNotFoundException("CatalogItem", id));
        if (item.getTenantId() == null || item.getSource() == CatalogSource.OFFICIAL) {
            throw new PharmacyException("Entrée partagée ou officielle : lecture seule", HttpStatus.CONFLICT);
        }
        return item;
    }

    private void assertNotDuplicate(String name, String dosage, DrugForm form, String tenantId, UUID selfId) {
        boolean dup = repository.findVisible(tenantId).stream()
            .filter(c -> !Objects.equals(c.getId(), selfId))
            .anyMatch(c -> sameIdentity(c, name, blankToNull(dosage), form));
        if (dup) {
            throw new PharmacyException("Une entrée de même nom, dosage et forme existe déjà", HttpStatus.CONFLICT);
        }
    }

    private static boolean sameIdentity(CatalogItem c, String name, String dosage, DrugForm form) {
        return c.getName().equalsIgnoreCase(name.trim())
            && Objects.equals(normalize(c.getDosage()), normalize(dosage))
            && c.getForm() == form;
    }

    private static String normalize(String s) {
        return s == null ? null : s.trim().toLowerCase(Locale.ROOT);
    }

    private static void apply(CatalogItem item, CatalogItemRequest r) {
        item.setName(r.name().trim());
        item.setInn(r.inn());
        item.setAtcCode(r.atcCode());
        item.setDosage(blankToNull(r.dosage()));
        item.setForm(r.form());
        item.setManufacturer(r.manufacturer());
        item.setStorageConditions(r.storageConditions());
        item.setKind(r.kind());
    }

    private static boolean contains(String value, String q) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(q);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static String text(Row row, int col) {
        Cell cell = row.getCell(col);
        if (cell == null) {
            return "";
        }
        return switch (cell.getCellType()) {
            case NUMERIC -> String.valueOf(cell.getNumericCellValue());
            case STRING -> cell.getStringCellValue().trim();
            default -> "";
        };
    }
}
