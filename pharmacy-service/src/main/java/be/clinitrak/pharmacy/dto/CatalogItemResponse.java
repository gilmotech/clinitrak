package be.clinitrak.pharmacy.dto;

import be.clinitrak.pharmacy.domain.entity.CatalogItem;
import be.clinitrak.pharmacy.domain.enums.CatalogKind;
import be.clinitrak.pharmacy.domain.enums.DrugForm;

import java.util.UUID;

/**
 * Entrée du catalogue.
 *
 * @param id                identifiant
 * @param name              nom
 * @param inn               DCI
 * @param atcCode           code ATC
 * @param dosage            dosage
 * @param form              forme
 * @param manufacturer      fabricant
 * @param storageConditions conservation
 * @param kind              nature
 * @param active            actif
 * @param shared            {@code true} si entrée partagée (lecture seule)
 * @param source            provenance (MANUAL, IMPORT, OFFICIAL)
 * @param sourceId          identifiant dans la source externe, éventuellement null
 */
public record CatalogItemResponse(UUID id, String name, String inn, String atcCode, String dosage, DrugForm form,
                                  String manufacturer, String storageConditions, CatalogKind kind, boolean active,
                                  boolean shared, be.clinitrak.pharmacy.domain.enums.CatalogSource source,
                                  String sourceId) {

    /**
     * @param c entité
     * @return réponse
     */
    public static CatalogItemResponse from(CatalogItem c) {
        return new CatalogItemResponse(c.getId(), c.getName(), c.getInn(), c.getAtcCode(), c.getDosage(), c.getForm(),
            c.getManufacturer(), c.getStorageConditions(), c.getKind(), c.isActive(), c.getTenantId() == null,
            c.getSource(), c.getSourceId());
    }
}
