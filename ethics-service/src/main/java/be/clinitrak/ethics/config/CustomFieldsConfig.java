package be.clinitrak.ethics.config;

import be.clinitrak.ethics.service.EthicsReviewService;
import be.clinitrak.ethics.tenant.TenantContext;
import be.clinitrak.fields.FieldDefinitionService;
import be.clinitrak.fields.FieldTenantResolver;
import be.clinitrak.fields.FieldType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Branche le module partagé {@code custom-fields} : tenant courant et champs système de l'objet « avis éthique ».
 * Les champs système décrivent des colonnes natives (valeur stockée dans la colonne, non supprimables).
 */
@Configuration
public class CustomFieldsConfig {

    /** @return le tenant de la requête en cours */
    @Bean
    public FieldTenantResolver fieldTenantResolver() {
        return TenantContext::getTenantId;
    }

    /** @return champ système : type d'avis */
    @Bean
    public FieldDefinitionService.SystemField ethicsReviewTypeField() {
        return new FieldDefinitionService.SystemField(EthicsReviewService.OBJECT_TYPE, "review_type", "Type d'avis",
            FieldType.SELECT, true, 10);
    }

    /** @return champ système : date de soumission */
    @Bean
    public FieldDefinitionService.SystemField ethicsSubmissionDateField() {
        return new FieldDefinitionService.SystemField(EthicsReviewService.OBJECT_TYPE, "submission_date",
            "Date de soumission", FieldType.DATE, true, 20);
    }

    /** @return champ système : rapporteur */
    @Bean
    public FieldDefinitionService.SystemField ethicsRapporteurField() {
        return new FieldDefinitionService.SystemField(EthicsReviewService.OBJECT_TYPE, "rapporteur_name", "Rapporteur",
            FieldType.TEXT, false, 30);
    }

    /** @return champ système : date d'examen */
    @Bean
    public FieldDefinitionService.SystemField ethicsReviewDateField() {
        return new FieldDefinitionService.SystemField(EthicsReviewService.OBJECT_TYPE, "review_date", "Date d'examen",
            FieldType.DATE, false, 40);
    }

    /** @return champ système : date du prochain examen */
    @Bean
    public FieldDefinitionService.SystemField ethicsNextReviewDateField() {
        return new FieldDefinitionService.SystemField(EthicsReviewService.OBJECT_TYPE, "next_review_date",
            "Prochain examen", FieldType.DATE, false, 50);
    }

    /** @return champ système : commentaires */
    @Bean
    public FieldDefinitionService.SystemField ethicsCommentsField() {
        return new FieldDefinitionService.SystemField(EthicsReviewService.OBJECT_TYPE, "comments", "Commentaires",
            FieldType.LONG_TEXT, false, 60);
    }
}
