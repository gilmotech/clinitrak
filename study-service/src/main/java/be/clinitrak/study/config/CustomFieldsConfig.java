package be.clinitrak.study.config;

import be.clinitrak.fields.FieldDefinitionService;
import be.clinitrak.fields.FieldTenantResolver;
import be.clinitrak.fields.FieldType;
import be.clinitrak.study.service.StudyService;
import be.clinitrak.study.tenant.TenantContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Branche le module partagé {@code custom-fields} : tenant courant et champs système de l'objet « étude ».
 * Les champs système décrivent des colonnes natives (valeur stockée dans la colonne, non supprimables).
 */
@Configuration
public class CustomFieldsConfig {

    /** @return le tenant de la requête en cours */
    @Bean
    public FieldTenantResolver fieldTenantResolver() {
        return TenantContext::getTenantId;
    }

    /** @return champs système d'une étude (libellés adaptables par tenant) */
    @Bean
    public FieldDefinitionService.SystemField studyTitleField() {
        return new FieldDefinitionService.SystemField(StudyService.OBJECT_TYPE, "title", "Titre", FieldType.TEXT, true, 10);
    }

    /** @return champ système : acronyme */
    @Bean
    public FieldDefinitionService.SystemField studyAcronymField() {
        return new FieldDefinitionService.SystemField(StudyService.OBJECT_TYPE, "acronym", "Acronyme", FieldType.TEXT, false, 20);
    }

    /** @return champ système : promoteur */
    @Bean
    public FieldDefinitionService.SystemField studySponsorField() {
        return new FieldDefinitionService.SystemField(StudyService.OBJECT_TYPE, "sponsor", "Promoteur", FieldType.TEXT, false, 30);
    }

    /** @return champ système : investigateur principal */
    @Bean
    public FieldDefinitionService.SystemField studyInvestigatorField() {
        return new FieldDefinitionService.SystemField(StudyService.OBJECT_TYPE, "principal_investigator",
            "Investigateur principal", FieldType.TEXT, false, 40);
    }

    /** @return champ système : domaine thérapeutique */
    @Bean
    public FieldDefinitionService.SystemField studyTherapeuticAreaField() {
        return new FieldDefinitionService.SystemField(StudyService.OBJECT_TYPE, "therapeutic_area",
            "Domaine thérapeutique", FieldType.TEXT, false, 50);
    }

    /** @return champ système : description */
    @Bean
    public FieldDefinitionService.SystemField studyDescriptionField() {
        return new FieldDefinitionService.SystemField(StudyService.OBJECT_TYPE, "description", "Description",
            FieldType.LONG_TEXT, false, 60);
    }
}
