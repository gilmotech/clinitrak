package be.clinitrak.pharmacy.service;

import be.clinitrak.pharmacy.domain.entity.CatalogItem;
import be.clinitrak.pharmacy.domain.enums.CatalogSource;
import be.clinitrak.pharmacy.domain.repository.CatalogItemRepository;
import be.clinitrak.pharmacy.dto.CatalogSyncResult;
import be.clinitrak.pharmacy.exception.PharmacyException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Synchronise les entrées {@link CatalogSource#OFFICIAL} partagées (tenant_id null) avec les
 * connecteurs de sources officielles déclarés.
 *
 * <p>Règles : upsert sur {@code source_id} ; une entrée disparue de la source est <b>désactivée</b>, jamais
 * supprimée (les médicaments déjà créés la référencent) ; une entrée qui réapparaît est réactivée. Garde-fous :
 * un instantané vide, ou qui désactiverait plus de la moitié des entrées officielles, est refusé sauf
 * {@code force}, pour qu'une source en panne ou tronquée ne vide pas le catalogue.
 */
@Slf4j
@Service
@Transactional
public class CatalogSyncService {

    private static final double MAX_DEACTIVATED_RATIO = 0.5;

    private final CatalogItemRepository repository;
    private final List<CatalogSourceConnector> connectors;

    /**
     * @param repository catalogue
     * @param connectors connecteurs déclarés comme beans (aucun tant qu'aucune source n'est branchée)
     */
    @org.springframework.beans.factory.annotation.Autowired
    public CatalogSyncService(CatalogItemRepository repository,
                              org.springframework.beans.factory.ObjectProvider<CatalogSourceConnector> connectors) {
        this(repository, connectors.orderedStream().toList());
    }

    CatalogSyncService(CatalogItemRepository repository, List<CatalogSourceConnector> connectors) {
        this.repository = repository;
        this.connectors = connectors;
    }

    /**
     * Lance la synchronisation de tous les connecteurs déclarés.
     *
     * @param force passe outre le garde-fou de désactivation massive
     * @return bilan cumulé
     * @throws PharmacyException 409 si aucune source officielle n'est configurée ou si un garde-fou refuse l'instantané
     */
    public CatalogSyncResult syncAll(boolean force) {
        if (connectors.isEmpty()) {
            throw new PharmacyException("Aucune source officielle configurée pour le catalogue", HttpStatus.CONFLICT);
        }
        int created = 0;
        int updated = 0;
        int deactivated = 0;
        for (CatalogSourceConnector connector : connectors) {
            CatalogSyncResult r = sync(connector, force);
            created += r.created();
            updated += r.updated();
            deactivated += r.deactivated();
        }
        return new CatalogSyncResult(created, updated, deactivated);
    }

    /**
     * Synchronise une source.
     *
     * @param connector source
     * @param force     passe outre le garde-fou de désactivation massive
     * @return bilan
     */
    CatalogSyncResult sync(CatalogSourceConnector connector, boolean force) {
        List<CatalogSourceConnector.Entry> snapshot = connector.fetch();
        if (snapshot == null || snapshot.isEmpty()) {
            throw new PharmacyException("La source " + connector.name() + " a renvoyé un instantané vide : synchronisation abandonnée",
                HttpStatus.CONFLICT);
        }
        Map<String, CatalogItem> existing = new HashMap<>();
        for (CatalogItem c : repository.findByTenantIdIsNullAndSource(CatalogSource.OFFICIAL)) {
            if (c.getSourceId() != null) {
                existing.put(c.getSourceId(), c);
            }
        }
        Set<String> seen = new HashSet<>();
        for (CatalogSourceConnector.Entry e : snapshot) {
            if (e.sourceId() == null || e.sourceId().isBlank() || e.name() == null || e.name().isBlank() || e.kind() == null) {
                throw new PharmacyException("Entrée invalide dans l'instantané de " + connector.name()
                    + " (identifiant, nom et nature obligatoires) : synchronisation abandonnée", HttpStatus.CONFLICT);
            }
            if (!seen.add(e.sourceId())) {
                throw new PharmacyException("Identifiant source en double dans l'instantané : " + e.sourceId(), HttpStatus.CONFLICT);
            }
        }
        long toDeactivate = existing.values().stream()
            .filter(CatalogItem::isActive).filter(c -> !seen.contains(c.getSourceId())).count();
        long activeCount = existing.values().stream().filter(CatalogItem::isActive).count();
        if (!force && activeCount > 0 && toDeactivate > activeCount * MAX_DEACTIVATED_RATIO) {
            throw new PharmacyException("La synchronisation désactiverait " + toDeactivate + " des " + activeCount
                + " entrées officielles : instantané suspect, abandonnée (force=true pour passer outre)", HttpStatus.CONFLICT);
        }

        Instant now = Instant.now();
        int created = 0;
        int updated = 0;
        for (CatalogSourceConnector.Entry e : snapshot) {
            CatalogItem item = existing.get(e.sourceId());
            boolean isNew = item == null;
            if (isNew) {
                item = new CatalogItem();
                item.setTenantId(null);
                item.setSource(CatalogSource.OFFICIAL);
                item.setSourceId(e.sourceId());
            }
            boolean changed = isNew || differs(item, e) || !item.isActive();
            item.setName(e.name());
            item.setInn(e.inn());
            item.setAtcCode(e.atcCode());
            item.setDosage(e.dosage());
            item.setForm(e.form());
            item.setManufacturer(e.manufacturer());
            item.setStorageConditions(e.storageConditions());
            item.setKind(e.kind());
            item.setActive(true);
            item.setSourceSyncedAt(now);
            repository.save(item);
            if (isNew) {
                created++;
            } else if (changed) {
                updated++;
            }
        }
        int deactivated = 0;
        for (CatalogItem c : existing.values()) {
            if (c.isActive() && !seen.contains(c.getSourceId())) {
                c.setActive(false);
                c.setSourceSyncedAt(now);
                repository.save(c);
                deactivated++;
            }
        }
        log.info("Synchronisation catalogue {} : {} créées, {} mises à jour, {} désactivées", connector.name(), created, updated, deactivated);
        return new CatalogSyncResult(created, updated, deactivated);
    }

    private static boolean differs(CatalogItem c, CatalogSourceConnector.Entry e) {
        return !java.util.Objects.equals(c.getName(), e.name()) || !java.util.Objects.equals(c.getInn(), e.inn())
            || !java.util.Objects.equals(c.getAtcCode(), e.atcCode()) || !java.util.Objects.equals(c.getDosage(), e.dosage())
            || c.getForm() != e.form() || !java.util.Objects.equals(c.getManufacturer(), e.manufacturer())
            || !java.util.Objects.equals(c.getStorageConditions(), e.storageConditions()) || c.getKind() != e.kind();
    }
}
