package be.clinitrak.pharmacy.dto;

import be.clinitrak.pharmacy.domain.enums.CatalogKind;
import be.clinitrak.pharmacy.domain.enums.DrugForm;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * Création ou modification d'une entrée du catalogue.
 *
 * @param name              nom (obligatoire)
 * @param inn               dénomination commune internationale
 * @param atcCode           code ATC
 * @param dosage            dosage (ex : "0,9 %")
 * @param form              forme galénique
 * @param manufacturer      fabricant
 * @param storageConditions conditions de conservation
 * @param kind              nature (obligatoire)
 * @param active            actif ; défaut {@code true}
 */
public record CatalogItemRequest(
    @NotBlank String name, String inn, String atcCode, String dosage, DrugForm form,
    String manufacturer, String storageConditions, @NotNull CatalogKind kind, Boolean active
) {}
