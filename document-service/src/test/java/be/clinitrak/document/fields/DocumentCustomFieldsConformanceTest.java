package be.clinitrak.document.fields;

import be.clinitrak.fields.conformance.CustomFieldsConformanceTest;

/**
 * Prouve le branchement des champs configurables du document-service pour DOCUMENT : exécute le test de conformité de la bibliothèque
 * {@code custom-fields} sur le vrai {@code application.yml} (sans base de données).
 */
class DocumentCustomFieldsConformanceTest extends CustomFieldsConformanceTest {

    @Override
    protected String objectType() {
        return "DOCUMENT";
    }
}
