package be.clinitrak.exchange.fields;

import be.clinitrak.exchange.controller.ExchangeRequestController;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.access.prepost.PreAuthorize;

import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.Properties;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Les rôles autorisés à écrire les champs configurables d'une demande d'échange (configuration) doivent être
 * exactement ceux que les endpoints internes d'exchange-service acceptent, hors administrateurs (la bibliothèque les
 * ajoute toujours) : ni un rôle que personne ne peut porter, ni un rôle qui verrait les demandes sans pouvoir
 * renseigner leurs champs.
 */
@DisplayName("Champs d'EXCHANGE_REQUEST : rôles d'écriture alignés sur les endpoints internes")
class ExchangeFieldRolesAlignmentTest {

    private static final Set<String> ADMINS = Set.of("ROLE_SUPER_ADMIN", "ROLE_ADMIN_TENANT");
    /** Rôles de file à accès restreint (CE, pharmacie, facturation, ...) : lecture et messagerie, jamais l'écriture des champs. */
    private static final Set<String> READ_ONLY = Set.of("ROLE_CE_SECRETARY", "ROLE_CE_COORDINATOR", "ROLE_CTC_DESK", "ROLE_CTC_CRA", "ROLE_CTC_PM", "ROLE_CTC_COFI",
        "ROLE_PHARMACIST", "ROLE_INVESTIGATOR");

    @Test
    @DisplayName("write-roles = rôles des @PreAuthorize des endpoints internes (hors administrateurs)")
    void writeRolesMatchInternalEndpoints() {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource("application.yml"));
        Properties props = yaml.getObject();
        String configured = props.getProperty("clinitrak.fields.write-roles.EXCHANGE_REQUEST");
        assertThat(configured).isNotBlank();
        Set<String> config = new TreeSet<>(Arrays.stream(configured.split(",")).map(String::trim).toList());

        Set<String> endpoints = new TreeSet<>();
        int internal = 0;
        for (Method m : ExchangeRequestController.class.getDeclaredMethods()) {
            PreAuthorize pa = m.getAnnotation(PreAuthorize.class);
            if (pa == null) {
                continue;
            }
            internal++;
            Matcher roles = Pattern.compile("'([A-Z_]+)'").matcher(pa.value());
            Set<String> found = new TreeSet<>();
            while (roles.find()) {
                found.add("ROLE_" + roles.group(1));
            }
            found.removeAll(ADMINS);
            found.removeAll(READ_ONLY);
            endpoints.addAll(found);
        }

        assertThat(internal).as("endpoints internes protégés").isGreaterThanOrEqualTo(5);
        assertThat(config).containsExactlyElementsOf(endpoints);
    }
}
