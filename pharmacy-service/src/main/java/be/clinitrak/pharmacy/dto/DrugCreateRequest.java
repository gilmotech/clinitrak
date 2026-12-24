package be.clinitrak.pharmacy.dto;

import be.clinitrak.pharmacy.domain.enums.DrugCategory;
import be.clinitrak.pharmacy.domain.enums.DrugForm;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

/**
 * Requête de création d'un médicament expérimental.
 *
 * @param studyId            identifiant de l'étude clinique associée (obligatoire)
 * @param drugName           dénomination commerciale ou nom de code du médicament (obligatoire)
 * @param inn                dénomination commune internationale (DCI)
 * @param dosage             dosage (ex: "100mg")
 * @param form               forme pharmaceutique (obligatoire)
 * @param manufacturer       nom du fabricant
 * @param batchNumber        numéro de lot
 * @param expiryDate         date de péremption
 * @param storageConditions  conditions de stockage
 * @param category           catégorie réglementaire (IMP, NIMP, Placebo) (obligatoire)
 * @param randomizationCode  code de randomisation en clair (sera chiffré avant persistance)
 * @param customFields       valeurs des champs configurables (clé du champ → valeur), facultatif
 */
public record DrugCreateRequest(
    @NotBlank String studyId,
    String drugName,
    String inn,
    String dosage,
    DrugForm form,
    String manufacturer,
    String batchNumber,
    LocalDate expiryDate,
    String storageConditions,
    @NotNull DrugCategory category,
    String randomizationCode,
    Map<String, Object> customFields,
    UUID catalogId
) {

    /** Constructeur sans référence au catalogue. */
    public DrugCreateRequest(String studyId, String drugName, String inn, String dosage, DrugForm form,
                             String manufacturer, String batchNumber, LocalDate expiryDate, String storageConditions,
                             DrugCategory category, String randomizationCode, Map<String, Object> customFields) {
        this(studyId, drugName, inn, dosage, form, manufacturer, batchNumber, expiryDate, storageConditions,
            category, randomizationCode, customFields, null);
    }
}
