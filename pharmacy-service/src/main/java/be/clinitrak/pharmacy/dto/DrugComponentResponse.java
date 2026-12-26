package be.clinitrak.pharmacy.dto;

import be.clinitrak.pharmacy.domain.enums.ComponentRole;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Composant d'une préparation.
 *
 * @param id             identifiant du composant
 * @param catalog        entrée du catalogue, ou null
 * @param sourceDrugId   médicament d'étude composant, ou null
 * @param sourceDrugName nom du médicament d'étude composant, ou null
 * @param role           rôle
 * @param quantity       quantité
 * @param unit           unité
 * @param notes          remarques
 */
public record DrugComponentResponse(UUID id, CatalogItemResponse catalog, UUID sourceDrugId, String sourceDrugName,
                                    ComponentRole role, BigDecimal quantity, String unit, String notes) {}
