package be.clinitrak.ethics.service;

import be.clinitrak.ethics.domain.entity.EthicsReview;
import be.clinitrak.ethics.domain.repository.EthicsReviewRepository;
import be.clinitrak.ethics.exception.EthicsException;
import be.clinitrak.ethics.tenant.TenantContext;
import be.clinitrak.fields.CustomFields;
import be.clinitrak.fields.CustomValuesService;
import be.clinitrak.fields.FieldDefinition;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Export Excel des avis du comité du tenant courant, avec les champs configurables ({@value EthicsReviewService#OBJECT_TYPE})
 * en colonnes. Mêmes avis que la liste ({@code GET /api/v1/ethics/reviews}) : non supprimés, du tenant, du plus récent au plus
 * ancien. Les droits de lecture par champ sont ceux de l'appelant ; aucune valeur n'est journalisée.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class EthicsReviewExportService {

    /** Nombre maximal d'avis exportables ; au-delà, 400. */
    public static final int MAX_ROWS = 10_000;

    private final EthicsReviewRepository reviewRepository;
    private final CustomFields customFields;
    private final CustomValuesService customValues;

    /**
     * Génère le classeur.
     *
     * @return octets du fichier .xlsx
     * @throws EthicsException 400 si plus de {@value #MAX_ROWS} avis ou tenant non résolu
     */
    public byte[] export() {
        UUID tenantId = resolveTenantId();
        long count = reviewRepository.countByTenantIdAndDeletedFalse(tenantId);
        if (count > MAX_ROWS) {
            throw new EthicsException("Export limité à " + MAX_ROWS + " avis (" + count + " trouvés)");
        }
        List<EthicsReview> reviews = reviewRepository.findByTenantIdAndDeletedFalse(tenantId,
            Sort.by(Sort.Order.desc("submissionDate"), Sort.Order.asc("id")));

        List<FieldDefinition> defs = customFields.definitions(EthicsReviewService.OBJECT_TYPE).stream()
            .filter(d -> d.active() && !d.systemField()
                && customFields.readableField(EthicsReviewService.OBJECT_TYPE, d.fieldKey()).isPresent())
            .sorted(Comparator.comparingInt(FieldDefinition::displayOrder))
            .toList();

        Map<UUID, Map<String, Object>> values = new HashMap<>();
        if (!defs.isEmpty()) {
            List<UUID> ids = reviews.stream().map(EthicsReview::getId).toList();
            // un appel groupé par tranche de MAX_EXPORT_IDS (un seul pour tout export courant), jamais un par ligne
            for (int i = 0; i < ids.size(); i += CustomValuesService.MAX_EXPORT_IDS) {
                values.putAll(customValues.valuesFor(EthicsReviewService.OBJECT_TYPE,
                    ids.subList(i, Math.min(ids.size(), i + CustomValuesService.MAX_EXPORT_IDS))));
            }
        }
        log.info("Export Excel des avis CE : {} lignes, {} colonnes configurables (tenant: {})",
            reviews.size(), defs.size(), tenantId);
        return EthicsReviewWorkbook.build(reviews, defs, values);
    }

    private UUID resolveTenantId() {
        String tenant = TenantContext.getTenantId();
        if (tenant == null || tenant.isBlank()) {
            throw new EthicsException("Tenant non résolu — vérifiez le header X-Tenant-ID ou le token JWT");
        }
        try {
            return UUID.fromString(tenant);
        } catch (IllegalArgumentException e) {
            throw new EthicsException("Identifiant de tenant invalide");
        }
    }
}
