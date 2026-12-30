package be.clinitrak.ctc.config;

import be.clinitrak.ctc.service.SponsorStudyService;
import be.clinitrak.ctc.tenant.TenantContext;
import be.clinitrak.fields.FieldDefinitionService;
import be.clinitrak.fields.FieldTenantResolver;
import be.clinitrak.fields.FieldType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Branche le module partagé {@code custom-fields} : tenant courant et champs système du dossier CTC d'une étude.
 * Les champs système décrivent des colonnes natives (valeur stockée dans la colonne, non supprimables).
 */
@Configuration
public class CustomFieldsConfig {

    /** @return le tenant de la requête en cours */
    @Bean
    public FieldTenantResolver fieldTenantResolver() {
        return TenantContext::getTenantId;
    }

    /** @return champ système : identifiant de l'étude */
    @Bean
    public FieldDefinitionService.SystemField ctcStudyIdField() {
        return new FieldDefinitionService.SystemField(SponsorStudyService.OBJECT_TYPE, "study_id", "Étude", FieldType.TEXT, true, 10);
    }

    /** @return champ système : chef de projet */
    @Bean
    public FieldDefinitionService.SystemField ctcProjectManagerField() {
        return new FieldDefinitionService.SystemField(SponsorStudyService.OBJECT_TYPE, "project_manager_id",
            "Chef de projet", FieldType.TEXT, false, 20);
    }

    /** @return champ système : budget total */
    @Bean
    public FieldDefinitionService.SystemField ctcBudgetTotalField() {
        return new FieldDefinitionService.SystemField(SponsorStudyService.OBJECT_TYPE, "budget_total",
            "Budget total", FieldType.NUMBER, false, 30);
    }

    /** @return champ système : budget dépensé */
    @Bean
    public FieldDefinitionService.SystemField ctcBudgetSpentField() {
        return new FieldDefinitionService.SystemField(SponsorStudyService.OBJECT_TYPE, "budget_spent",
            "Budget dépensé", FieldType.NUMBER, false, 40);
    }

    /** @return champ système : statut réglementaire */
    @Bean
    public FieldDefinitionService.SystemField ctcRegulatoryStatusField() {
        return new FieldDefinitionService.SystemField(SponsorStudyService.OBJECT_TYPE, "regulatory_status",
            "Statut réglementaire", FieldType.TEXT, false, 50);
    }
}
