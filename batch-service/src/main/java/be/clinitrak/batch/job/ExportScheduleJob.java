package be.clinitrak.batch.job;

import be.clinitrak.batch.client.ServiceAuthClient;
import be.clinitrak.batch.feign.BillingClient;
import be.clinitrak.batch.feign.NotificationClient;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.scope.context.ChunkContext;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.StepContribution;
import org.springframework.batch.core.step.builder.StepBuilder;
import org.springframework.batch.core.step.tasklet.Tasklet;
import org.springframework.batch.infrastructure.repeat.RepeatStatus;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.PlatformTransactionManager;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Job des envois d'export planifiés. Chaque jour, pour chaque tenant qui a le module BILLING, demande au billing-service
 * d'exécuter les envois dus (profil d'export vers destination webhook, pour le mois précédent). C'est le billing-service qui décide
 * ce qui est dû et ne rejoue jamais un envoi réussi du mois : relancer le job est sans risque. Un tenant en erreur ou un envoi
 * en échec n'arrête pas les autres, mais le job échoue à la fin pour que ce soit visible dans l'historique.
 */
@Slf4j
@Configuration("exportScheduleJobConfiguration")
@RequiredArgsConstructor
public class ExportScheduleJob {

    /** Nom du job utilisé pour le déclenchement manuel. */
    public static final String JOB_NAME = "exportScheduleJob";
    /** Module requis pour qu'un tenant soit traité. */
    public static final String BILLING_MODULE = "BILLING";

    private static final int MAX_MAIL_LINES = 20;

    private final BillingClient billingClient;
    private final NotificationClient notificationClient;
    private final ServiceAuthClient serviceAuthClient;
    private final JobRepository jobRepository;
    private final PlatformTransactionManager transactionManager;

    /** @return le job Spring Batch */
    @Bean(name = JOB_NAME)
    public Job exportScheduleJob() {
        return new JobBuilder(JOB_NAME, jobRepository).start(exportScheduleStep()).build();
    }

    /** @return l'étape unique */
    @Bean
    public Step exportScheduleStep() {
        return new StepBuilder("exportScheduleStep", jobRepository).tasklet(exportScheduleTasklet(), transactionManager).build();
    }

    /**
     * Prévient par e-mail le rôle comptable choisi dans les paramètres de facturation (le même que pour les brouillons d'échéances)
     * qu'un envoi d'export a échoué. Sans rôle configuré : aucun e-mail. Ne propage jamais d'exception ; le motif transmis est le
     * motif court de l'historique (jamais de jeton ni de contenu).
     */
    void notifyFailures(ServiceAuthClient.TenantInfo tenant, String bearer, List<String> failed) {
        try {
            Map<String, Object> settings = billingClient.settings(bearer);
            Object role = settings == null ? null : settings.get("draftNotificationRole");
            if (role == null || String.valueOf(role).isBlank()) {
                return;
            }
            Map<String, Object> vars = new HashMap<>();
            vars.put("lines", failed.stream().limit(MAX_MAIL_LINES).toList());
            for (ServiceAuthClient.Recipient r : serviceAuthClient.recipients(tenant.id(), String.valueOf(role))) {
                try {
                    Map<String, Object> request = new HashMap<>();
                    request.put("recipientEmail", r.email());
                    request.put("recipientUserId", r.userId().toString());
                    request.put("type", "BILLING_EXPORT_FAILED");
                    request.put("subject", "[CliniTrak] Envoi d'export comptable en échec");
                    request.put("templateName", "billing-export-failed");
            // Chemin interne ouvert au clic sur la notification dans l'application
            request.put("targetUrl", "/billing");
                    request.put("templateVars", vars);
                    notificationClient.sendNotification(bearer, request);
                } catch (Exception ex) {
                    log.error("[BATCH] Alerte d'export non envoyée à un destinataire du tenant {} : {}", tenant.slug(), ex.getMessage());
                }
            }
        } catch (Exception ex) {
            log.error("[BATCH] Alerte d'export en échec pour le tenant {} : {}", tenant.slug(), ex.getMessage());
        }
    }

    /** @return le tasklet d'exécution */
    @Bean
    public Tasklet exportScheduleTasklet() {
        return (StepContribution contribution, ChunkContext chunkContext) -> {
            int sent = 0;
            int failures = 0;
            for (ServiceAuthClient.TenantInfo tenant : serviceAuthClient.tenants()) {
                if (!tenant.modules().contains(BILLING_MODULE)) {
                    continue;
                }
                try {
                    String bearer = serviceAuthClient.bearer(tenant.id());
                    List<Map<String, Object>> results = billingClient.runDueExports(bearer);
                    List<String> failed = new ArrayList<>();
                    for (Map<String, Object> r : results == null ? List.<Map<String, Object>>of() : results) {
                        if ("SENT".equals(r.get("status"))) {
                            sent++;
                            log.info("[BATCH] Tenant {} : envoi planifié {} réussi", tenant.slug(), r.get("scheduleId"));
                        } else {
                            failures++;
                            failed.add(r.get("profileName") + " → " + r.get("destinationName") + " : " + r.get("error"));
                            log.error("[BATCH] Tenant {} : envoi planifié {} en échec : {}", tenant.slug(), r.get("scheduleId"), r.get("error"));
                        }
                    }
                    if (!failed.isEmpty()) {
                        notifyFailures(tenant, bearer, failed);
                    }
                } catch (Exception ex) {
                    failures++;
                    log.error("[BATCH] Envois planifiés en échec pour le tenant {} : {}", tenant.slug(), ex.getMessage());
                }
            }
            contribution.incrementWriteCount(sent);
            if (failures > 0) {
                throw new IllegalStateException(failures + " envoi(s) d'export planifié(s) en échec");
            }
            return RepeatStatus.FINISHED;
        };
    }
}
