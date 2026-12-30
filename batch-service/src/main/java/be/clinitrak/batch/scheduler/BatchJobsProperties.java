package be.clinitrak.batch.scheduler;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Activation des jobs planifiés ({@code clinitrak.batch.jobs.*}).
 *
 * <p>Ces jobs sont globaux (non liés à un tenant) et leurs destinataires ne sont pas encore issus des données du
 * client : ils sont <b>désactivés par défaut</b> et un déploiement ne doit activer que ceux des modules dont il
 * dispose (ex. {@code weekly-report} seulement avec PHARMACY).
 *
 * @param nightlyReminder rappel nocturne (nécessite ETHICS ou CTC)
 * @param weeklyReport    rapport hebdomadaire des alertes de stock (nécessite PHARMACY)
 * @param billingDue      génération quotidienne des brouillons d'échéances de facturation dues (nécessite BILLING et CTC)
 * @param exportSchedule  envois d'export comptable planifiés (webhook) dus ce jour (nécessite BILLING)
 */
@ConfigurationProperties(prefix = "clinitrak.batch.jobs")
public record BatchJobsProperties(
    @DefaultValue("false") boolean nightlyReminder,
    @DefaultValue("false") boolean weeklyReport,
    @DefaultValue("false") boolean billingDue,
    @DefaultValue("false") boolean exportSchedule
) {
}
