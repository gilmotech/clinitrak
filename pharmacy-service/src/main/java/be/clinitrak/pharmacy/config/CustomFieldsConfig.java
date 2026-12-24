package be.clinitrak.pharmacy.config;

import be.clinitrak.fields.FieldDefinitionService;
import be.clinitrak.fields.FieldTenantResolver;
import be.clinitrak.fields.FieldType;
import be.clinitrak.pharmacy.service.DrugService;
import be.clinitrak.pharmacy.tenant.TenantContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Branche le module partagé {@code custom-fields} : tenant courant et champs système de l'objet « médicament ».
 * Les champs système décrivent des colonnes natives (valeur stockée dans la colonne, non supprimables).
 */
@Configuration
public class CustomFieldsConfig {

    /** @return le tenant de la requête en cours */
    @Bean
    public FieldTenantResolver fieldTenantResolver() {
        return TenantContext::getTenantId;
    }

    /** @return champ système : nom du médicament */
    @Bean
    public FieldDefinitionService.SystemField drugNameField() {
        return new FieldDefinitionService.SystemField(DrugService.OBJECT_TYPE, "drug_name", "Nom du médicament",
            FieldType.TEXT, true, 10);
    }

    /** @return champ système : DCI */
    @Bean
    public FieldDefinitionService.SystemField drugInnField() {
        return new FieldDefinitionService.SystemField(DrugService.OBJECT_TYPE, "inn", "DCI", FieldType.TEXT, false, 20);
    }

    /** @return champ système : dosage */
    @Bean
    public FieldDefinitionService.SystemField drugDosageField() {
        return new FieldDefinitionService.SystemField(DrugService.OBJECT_TYPE, "dosage", "Dosage", FieldType.TEXT, false, 30);
    }

    /** @return champ système : fabricant */
    @Bean
    public FieldDefinitionService.SystemField drugManufacturerField() {
        return new FieldDefinitionService.SystemField(DrugService.OBJECT_TYPE, "manufacturer", "Fabricant",
            FieldType.TEXT, false, 40);
    }

    /** @return champ système : numéro de lot */
    @Bean
    public FieldDefinitionService.SystemField drugBatchNumberField() {
        return new FieldDefinitionService.SystemField(DrugService.OBJECT_TYPE, "batch_number", "Numéro de lot",
            FieldType.TEXT, false, 50);
    }

    /** @return champ système : conditions de stockage */
    @Bean
    public FieldDefinitionService.SystemField drugStorageConditionsField() {
        return new FieldDefinitionService.SystemField(DrugService.OBJECT_TYPE, "storage_conditions",
            "Conditions de stockage", FieldType.LONG_TEXT, false, 60);
    }
}
