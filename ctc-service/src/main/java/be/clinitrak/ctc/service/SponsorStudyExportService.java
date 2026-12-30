package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.entity.SponsorCUSLStudy;
import be.clinitrak.ctc.domain.repository.SponsorCUSLStudyRepository;
import be.clinitrak.ctc.exception.CtcException;
import be.clinitrak.fields.CustomFields;
import be.clinitrak.fields.CustomValuesService;
import be.clinitrak.fields.FieldDefinition;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Export Excel des dossiers CTC du tenant courant, avec les champs configurables ({@value SponsorStudyService#OBJECT_TYPE})
 * en colonnes. Mêmes dossiers que la liste ({@code GET /api/v1/ctc/sponsor-studies}) : non supprimés, du tenant. Les droits
 * de lecture par champ sont ceux de l'appelant ; aucune valeur n'est journalisée.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SponsorStudyExportService {

    /** Nombre maximal de dossiers exportables ; au-delà, 400. */
    public static final int MAX_ROWS = 10_000;

    private final SponsorCUSLStudyRepository repository;
    private final CustomFields customFields;
    private final CustomValuesService customValues;

    /**
     * Génère le classeur.
     *
     * @param tenantId identifiant du tenant courant
     * @return octets du fichier .xlsx
     * @throws CtcException 400 si plus de {@value #MAX_ROWS} dossiers ou tenant non résolu
     */
    public byte[] export(String tenantId) {
        if (tenantId == null || tenantId.isBlank()) {
            throw new CtcException("Tenant non résolu — vérifiez le header X-Tenant-ID ou le token JWT");
        }
        long count = repository.countByTenantIdAndDeletedFalse(tenantId);
        if (count > MAX_ROWS) {
            throw new CtcException("Export limité à " + MAX_ROWS + " dossiers (" + count + " trouvés)");
        }
        List<SponsorCUSLStudy> studies = repository.findByTenantIdAndDeletedFalse(tenantId,
            Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("id")));

        List<FieldDefinition> defs = customFields.definitions(SponsorStudyService.OBJECT_TYPE).stream()
            .filter(d -> d.active() && !d.systemField()
                && customFields.readableField(SponsorStudyService.OBJECT_TYPE, d.fieldKey()).isPresent())
            .sorted(Comparator.comparingInt(FieldDefinition::displayOrder))
            .toList();

        Map<UUID, Map<String, Object>> values = new HashMap<>();
        if (!defs.isEmpty()) {
            List<UUID> ids = studies.stream().map(SponsorCUSLStudy::getId).toList();
            // un appel groupé par tranche de MAX_EXPORT_IDS (un seul pour tout export courant), jamais un par ligne
            for (int i = 0; i < ids.size(); i += CustomValuesService.MAX_EXPORT_IDS) {
                values.putAll(customValues.valuesFor(SponsorStudyService.OBJECT_TYPE,
                    ids.subList(i, Math.min(ids.size(), i + CustomValuesService.MAX_EXPORT_IDS))));
            }
        }
        log.info("Export Excel des dossiers CTC : {} lignes, {} colonnes configurables (tenant: {})",
            studies.size(), defs.size(), tenantId);
        return SponsorStudyWorkbook.build(studies, defs, values);
    }
}
