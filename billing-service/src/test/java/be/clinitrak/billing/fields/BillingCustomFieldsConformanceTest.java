package be.clinitrak.billing.fields;

import be.clinitrak.fields.conformance.CustomFieldsConformanceTest;

/**
 * Prouve le branchement des champs configurables du billing-service pour INVOICE : exécute le test de conformité de la bibliothèque
 * {@code custom-fields} sur le vrai {@code application.yml} (sans base de données).
 */
class BillingCustomFieldsConformanceTest extends CustomFieldsConformanceTest {

    @Override
    protected String objectType() {
        return "INVOICE";
    }

    @Override
    protected String lockedGuardValue() {
        return null;  // décision D4 : la comptabilité peut corriger après émission, pas de garde d'état
    }
}
