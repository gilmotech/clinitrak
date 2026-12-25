package be.clinitrak.fields.conformance;

/** Exécute le test de conformité sur une configuration d'exemple (vérifie le test lui-même, avec une garde d'état). */
class SampleConformanceTest extends CustomFieldsConformanceTest {

    @Override
    protected String objectType() {
        return "SAMPLE";
    }

    @Override
    protected String lockedGuardValue() {
        return "CLOSED";
    }

    @Override
    protected String configurationLocation() {
        return "conformance-sample.yml";
    }

    @Override
    protected String masterChangelogLocation() {
        return "conformance-sample-master.xml";
    }
}
