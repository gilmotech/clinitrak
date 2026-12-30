package be.clinitrak.ethics.fields;

import be.clinitrak.fields.conformance.CustomFieldsConformanceTest;

/**
 * Prouve le branchement des champs configurables du ethics-service pour ETHICS_REVIEW : exécute le test de conformité de la bibliothèque
 * {@code custom-fields} sur le vrai {@code application.yml} (sans base de données).
 */
class EthicsCustomFieldsConformanceTest extends CustomFieldsConformanceTest {

    @Override
    protected String objectType() {
        return "ETHICS_REVIEW";
    }

    @Override
    protected String lockedGuardValue() {
        return "APPROVED";
    }
}
