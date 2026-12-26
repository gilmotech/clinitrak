package be.clinitrak.fields.conformance;

/** Même test sur un objet sans garde d'état (branche « pas de garde » du test de conformité). */
class SampleNoGuardConformanceTest extends CustomFieldsConformanceTest {

    @Override
    protected String objectType() {
        return "FREE";
    }

    @Override
    protected String configurationLocation() {
        return "conformance-sample-free.yml";
    }

    @Override
    protected String masterChangelogLocation() {
        return "conformance-sample-master.xml";
    }
}
