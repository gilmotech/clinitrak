package be.clinitrak.batch.job;

import be.clinitrak.batch.feign.NotificationClient;
import be.clinitrak.batch.client.ServiceAuthClient;
import be.clinitrak.batch.feign.PharmacyClient;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.StepContribution;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.scope.context.ChunkContext;
import org.springframework.batch.core.step.builder.StepBuilder;
import org.springframework.batch.core.step.tasklet.Tasklet;
import org.springframework.batch.infrastructure.repeat.RepeatStatus;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.PlatformTransactionManager;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Job Spring Batch de rapport hebdomadaire.
 * Exécuté chaque lundi à 6h00 : pour chaque tenant ayant le module PHARMACY, récupère les alertes de stock
 * (jeton de service limité au tenant) et notifie les pharmaciens réels du tenant.
 */
@Slf4j
@Configuration("weeklyReportJobConfiguration")
@RequiredArgsConstructor
public class WeeklyReportJob {

    private final PharmacyClient pharmacyClient;
    private final ServiceAuthClient serviceAuthClient;
    private final NotificationClient notificationClient;
    private final JobRepository jobRepository;
    private final PlatformTransactionManager transactionManager;

    /** Nom du job utilisé pour le déclenchement manuel. */
    public static final String JOB_NAME = "weeklyReportJob";

    /**
     * Définit le job Spring Batch de rapport hebdomadaire.
     *
     * @return Job Spring Batch configuré
     */
    @Bean(name = JOB_NAME)
    public Job weeklyReportJob() {
        return new JobBuilder(JOB_NAME, jobRepository)
                .start(weeklyReportStep())
                .build();
    }

    /**
     * Définit l'étape principale du rapport hebdomadaire.
     *
     * @return Step Spring Batch configuré
     */
    @Bean
    public Step weeklyReportStep() {
        return new StepBuilder("weeklyReportStep", jobRepository)
                .tasklet(weeklyReportTasklet(), transactionManager)
                .build();
    }

    /**
     * Tasklet qui consulte le pharmacy-service pour les alertes de stock
     * et envoie une notification hebdomadaire aux pharmaciens.
     *
     * @return Tasklet du rapport hebdomadaire
     */
    @Bean
    public Tasklet weeklyReportTasklet() {
        return (StepContribution contribution, ChunkContext chunkContext) -> {
            log.info("[BATCH] Démarrage du rapport hebdomadaire des alertes de stock");
            int total = 0;
            // auth-service indisponible : l'exception fait échouer le job (visible dans l'historique), pas un faux succès
            List<ServiceAuthClient.TenantInfo> tenants = serviceAuthClient.tenants();
            int failedTenants = 0;
            for (ServiceAuthClient.TenantInfo tenant : tenants) {
                if (!tenant.modules().contains(PHARMACY_MODULE)) {
                    continue;   // module non souscrit : rien à faire pour ce tenant
                }
                try {
                    total += reportForTenant(tenant);
                } catch (Exception ex) {
                    // un tenant en erreur ne bloque pas les autres
                    failedTenants++;
                    log.error("[BATCH] Rapport en échec pour le tenant {} : {}", tenant.slug(), ex.getMessage());
                }
            }
            contribution.incrementWriteCount(total);
            if (failedTenants > 0) {
                throw new IllegalStateException(failedTenants + " tenant(s) en échec sur le rapport hebdomadaire");
            }
            return RepeatStatus.FINISHED;
        };
    }

    /** Code du module Pharmacie dans le catalogue. */
    public static final String PHARMACY_MODULE = "PHARMACY";

    /** Rôle des destinataires du rapport. */
    public static final String RECIPIENT_ROLE = "ROLE_PHARMACIST";

    @SuppressWarnings("unchecked")
    private int reportForTenant(ServiceAuthClient.TenantInfo tenant) {
        String bearer = serviceAuthClient.bearer(tenant.id());
        Map<String, Object> response = pharmacyClient.getAlerts(bearer);
        List<Map<String, Object>> alerts = response == null ? List.of()
            : (List<Map<String, Object>>) response.getOrDefault("alerts", List.of());
        if (alerts.isEmpty()) {
            return 0;
        }
        for (ServiceAuthClient.Recipient r : serviceAuthClient.recipients(tenant.id(), RECIPIENT_ROLE)) {
            Map<String, Object> request = new HashMap<>();
            request.put("recipientEmail", r.email());
            request.put("recipientUserId", r.userId().toString());
            request.put("type", "STOCK_ALERT");
            request.put("subject", String.format("[CliniTrak] Rapport hebdomadaire : %d alerte(s) de stock", alerts.size()));
            request.put("templateName", "stock-alert");
            // Chemin interne ouvert au clic sur la notification dans l'application
            request.put("targetUrl", "/pharmacy");
            request.put("templateVars", Map.of("alertCount", alerts.size(), "alerts", alerts));
            notificationClient.sendNotification(bearer, request);
        }
        log.info("[BATCH] Tenant {} : {} alerte(s) notifiée(s)", tenant.slug(), alerts.size());
        return alerts.size();
    }
}
