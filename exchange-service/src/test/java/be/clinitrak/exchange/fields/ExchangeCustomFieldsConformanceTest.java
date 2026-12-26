package be.clinitrak.exchange.fields;

import be.clinitrak.fields.conformance.CustomFieldsConformanceTest;

/**
 * Prouve le branchement des champs configurables du exchange-service pour EXCHANGE_REQUEST (API interne générique) :
 * exécute le test de conformité de la bibliothèque {@code custom-fields} sur le vrai {@code application.yml}
 * (sans base de données). Pas de garde d'état pour les demandes d'échange.
 */
class ExchangeCustomFieldsConformanceTest extends CustomFieldsConformanceTest {

    @Override
    protected String objectType() {
        return "EXCHANGE_REQUEST";
    }

    @Override
    protected String lockedGuardValue() {
        return null;
    }
}
