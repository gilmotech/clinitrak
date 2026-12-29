package be.clinitrak.batch.job;

import be.clinitrak.batch.client.ServiceAuthClient;
import be.clinitrak.batch.feign.EthicsClient;
import be.clinitrak.batch.feign.NotificationClient;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.StepContribution;
import org.springframework.batch.core.step.builder.StepBuilder;
import org.springframework.batch.core.step.tasklet.Tasklet;
import org.springframework.batch.infrastructure.repeat.RepeatStatus;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.PlatformTransactionManager;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Rappels nocturnes des rapports annuels d'éthique, tenant par tenant.
 *
 * <p>Pour chaque tenant ayant le module ETHICS : lecture des rappels en attente (J-60, J-30, échéance dépassée)
 * dans ethics-service avec le jeton de service du tenant, envoi aux secrétaires du comité
 * ({@value #RECIPIENT_ROLE}) via notification-service, puis accusé d'envoi à ethics-service pour ne pas
 * renvoyer. Un rappel n'est marqué envoyé que si au moins un destinataire l'a reçu. Un tenant en erreur
 * n'arrête pas les autres mais le job se termine alors en échec, pour que le problème soit visible.
 */
@Slf4j
@Configuration("nightlyReminderJobConfiguration")
@RequiredArgsConstructor
public class NightlyReminderJob {

    /** Nom du job. */
    public static final String JOB_NAME = "nightlyReminderJob";
    /** Module requis pour traiter un tenant. */
    public static final String ETHICS_MODULE = "ETHICS";
    /** Rôle des destinataires des rappels. */
    public static final String RECIPIENT_ROLE = "ROLE_CE_SECRETARY";

    private final EthicsClient ethicsClient;
    private final ServiceAuthClient serviceAuthClient;
    private final NotificationClient notificationClient;
    private final JobRepository jobRepository;
    private final PlatformTransactionManager transactionManager;

    /** @return le job de rappel nocturne */
    @Bean(name = JOB_NAME)
    public Job nightlyReminderJob() {
        return new JobBuilder(JOB_NAME, jobRepository).start(nightlyReminderStep()).build();
    }

    /** @return l'étape unique du job */
    @Bean
    public Step nightlyReminderStep() {
        return new StepBuilder("nightlyReminderStep", jobRepository)
            .tasklet(nightlyReminderTasklet(), transactionManager).build();
    }

    /** @return le tasklet : liste des tenants, puis rappels de chaque tenant ETHICS */
    @Bean
    public Tasklet nightlyReminderTasklet() {
        return (StepContribution contribution, org.springframework.batch.core.scope.context.ChunkContext chunkContext) -> {
            log.info("[BATCH] Démarrage des rappels de rapports annuels");
            List<ServiceAuthClient.TenantInfo> tenants = serviceAuthClient.tenants();   // indisponible : le job échoue
            int sent = 0;
            int failedTenants = 0;
            for (ServiceAuthClient.TenantInfo tenant : tenants) {
                if (!tenant.modules().contains(ETHICS_MODULE)) {
                    continue;
                }
                try {
                    sent += remindTenant(tenant);
                } catch (Exception ex) {
                    failedTenants++;
                    log.error("[BATCH] Rappels en échec pour le tenant {} : {}", tenant.slug(), ex.getMessage());
                }
            }
            contribution.incrementWriteCount(sent);
            if (failedTenants > 0) {
                throw new IllegalStateException(failedTenants + " tenant(s) en échec sur les rappels de rapports annuels");
            }
            return RepeatStatus.FINISHED;
        };
    }

    private int remindTenant(ServiceAuthClient.TenantInfo tenant) {
        String bearer = serviceAuthClient.bearer(tenant.id());
        List<Map<String, Object>> reminders = ethicsClient.pendingReminders(bearer);
        if (reminders == null || reminders.isEmpty()) {
            return 0;
        }
        List<ServiceAuthClient.Recipient> recipients = serviceAuthClient.recipients(tenant.id(), RECIPIENT_ROLE);
        if (recipients.isEmpty()) {
            throw new IllegalStateException("aucun destinataire " + RECIPIENT_ROLE + " pour " + reminders.size() + " rappel(s)");
        }
        int done = 0;
        for (Map<String, Object> reminder : reminders) {
            boolean delivered = false;
            for (ServiceAuthClient.Recipient r : recipients) {
                try {
                    notificationClient.sendNotification(bearer, request(r, reminder));
                    delivered = true;
                } catch (Exception ex) {
                    log.error("[BATCH] Envoi du rappel {} en échec pour un destinataire du tenant {} : {}",
                        reminder.get("reportId"), tenant.slug(), ex.getMessage());
                }
            }
            if (delivered) {
                ethicsClient.markReminderSent(bearer, UUID.fromString(String.valueOf(reminder.get("reportId"))),
                    String.valueOf(reminder.get("threshold")));
                done++;
            }
        }
        log.info("[BATCH] Tenant {} : {} rappel(s) envoyé(s) sur {}", tenant.slug(), done, reminders.size());
        if (done < reminders.size()) {
            throw new IllegalStateException((reminders.size() - done) + " rappel(s) non envoyé(s)");
        }
        return done;
    }

    private static Map<String, Object> request(ServiceAuthClient.Recipient r, Map<String, Object> reminder) {
        long days = ((Number) reminder.get("daysUntilDue")).longValue();
        Map<String, Object> vars = new HashMap<>();
        vars.put("studyTitle", reminder.get("studyTitle"));
        vars.put("studyReference", reminder.get("studyNumber"));
        vars.put("deadline", String.valueOf(reminder.get("dueDate")));
        vars.put("daysRemaining", days < 0 ? "échéance dépassée de " + (-days) : String.valueOf(days));
        Map<String, Object> request = new HashMap<>();
        request.put("recipientEmail", r.email());
        request.put("recipientUserId", r.userId().toString());
        request.put("type", "ANNUAL_REPORT_DUE");
        request.put("subject", days < 0 ? "[CliniTrak] Rapport annuel en retard" : "[CliniTrak] Rappel : rapport annuel à recevoir");
        request.put("templateName", "annual-report-due");
            // Chemin interne ouvert au clic sur la notification dans l'application
            request.put("targetUrl", "/studies");
        request.put("templateVars", vars);
        return request;
    }
}
