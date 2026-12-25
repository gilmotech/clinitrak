package be.clinitrak.study.fields;

import be.clinitrak.fields.conformance.CustomFieldsConformanceTest;

/**
 * Prouve le branchement des champs configurables du study-service pour STUDY : exécute le test de conformité de la bibliothèque
 * {@code custom-fields} sur le vrai {@code application.yml} (sans base de données).
 */
class StudyCustomFieldsConformanceTest extends CustomFieldsConformanceTest {

    @Override
    protected String objectType() {
        return "STUDY";
    }

    @Override
    protected String lockedGuardValue() {
        return "CLOSED";
    }
}
