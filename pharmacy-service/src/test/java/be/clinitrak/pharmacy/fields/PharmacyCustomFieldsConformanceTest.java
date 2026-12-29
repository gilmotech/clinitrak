package be.clinitrak.pharmacy.fields;

import be.clinitrak.fields.conformance.CustomFieldsConformanceTest;

/**
 * Prouve le branchement des champs configurables du pharmacy-service pour DRUG : exécute le test de conformité de la bibliothèque
 * {@code custom-fields} sur le vrai {@code application.yml} (sans base de données).
 */
class PharmacyCustomFieldsConformanceTest extends CustomFieldsConformanceTest {

    @Override
    protected String objectType() {
        return "DRUG";
    }
}
