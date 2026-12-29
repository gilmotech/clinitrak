package be.clinitrak.batch.job;

import be.clinitrak.batch.client.ServiceAuthClient;
import be.clinitrak.batch.feign.BillingClient;
import be.clinitrak.batch.feign.CtcClient;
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
import java.util.UUID;

/**
 * Job de génération des échéances de facturation dues. Chaque jour, pour chaque tenant qui a les modules BILLING et
 * CTC, liste les contrats actifs à échéancier daté et demande au billing-service de créer les <b>brouillons</b> des
 * échéances dues et pas encore facturées (jamais d'émission automatique : un brouillon se relit avant émission).
 * Idempotent : une échéance déjà couverte par un brouillon ou une facture est ignorée. Un tenant ou un contrat en
 * erreur ne bloque pas les autres, mais le job échoue à la fin pour que ce soit visible dans l'historique.
 */
@Slf4j
@Configuration("billingDueJobConfiguration")
@RequiredArgsConstructor
public class BillingDueJob {

    /** Nom du job utilisé pour le déclenchement manuel. */
    public static final String JOB_NAME = "billingDueJob";

    /** Modules requis pour qu'un tenant soit traité. */
    public static final String BILLING_MODULE = "BILLING";
    /** Module CTC (porteur des contrats). */
    public static final String CTC_MODULE = "CTC";
    /** Nombre maximal de lignes détaillées dans l'e-mail ; le reste est résumé. */
    public static final int MAX_MAIL_LINES = 20;

    private final CtcClient ctcClient;
    private final BillingClient billingClient;
    private final NotificationClient notificationClient;
    private final ServiceAuthClient serviceAuthClient;
    private final JobRepository jobRepository;
    private final PlatformTransactionManager transactionManager;

    /** @return le job Spring Batch */
    @Bean(name = JOB_NAME)
    public Job billingDueJob() {
        return new JobBuilder(JOB_NAME, jobRepository).start(billingDueStep()).build();
    }

    /** @return l'étape unique */
    @Bean
    public Step billingDueStep() {
        return new StepBuilder("billingDueStep", jobRepository).tasklet(billingDueTasklet(), transactionManager).build();
    }

    /** @return le tasklet de génération */
    @Bean
    public Tasklet billingDueTasklet() {
        return (StepContribution contribution, ChunkContext chunkContext) -> {
            int created = 0;
            int failures = 0;
            // auth-service indisponible : l'exception fait échouer le job, pas un faux succès
            for (ServiceAuthClient.TenantInfo tenant : serviceAuthClient.tenants()) {
                if (!tenant.modules().contains(BILLING_MODULE) || !tenant.modules().contains(CTC_MODULE)) {
                    continue;
                }
                try {
                    String bearer = serviceAuthClient.bearer(tenant.id());
                    List<UUID> contracts = ctcClient.billableContracts(bearer);
                    List<Map<String, Object>> tenantDrafts = new ArrayList<>();
                    for (UUID contract : contracts == null ? List.<UUID>of() : contracts) {
                        try {
                            List<Map<String, Object>> drafts = billingClient.generateDue(bearer, contract);
                            int n = drafts == null ? 0 : drafts.size();
                            created += n;
                            if (n > 0) {
                                tenantDrafts.addAll(drafts);
                            }
                            if (n > 0) {
                                log.info("[BATCH] Tenant {} contrat {} : {} brouillon(s) d'échéance créé(s)", tenant.slug(), contract, n);
                            }
                        } catch (Exception ex) {
                            failures++;
                            log.error("[BATCH] Échéances en échec (tenant {}, contrat {}) : {}", tenant.slug(), contract, ex.getMessage());
                        }
                    }
                    if (!tenantDrafts.isEmpty() && !notifyDrafts(tenant, bearer, tenantDrafts)) {
                        failures++;
                    }
                } catch (Exception ex) {
                    failures++;
                    log.error("[BATCH] Facturation des échéances en échec pour le tenant {} : {}", tenant.slug(), ex.getMessage());
                }
            }
            contribution.incrementWriteCount(created);
            if (failures > 0) {
                throw new IllegalStateException(failures + " tenant(s) ou contrat(s) en échec sur la génération des échéances");
            }
            return RepeatStatus.FINISHED;
        };
    }

    /**
     * Prévient par e-mail les utilisateurs du rôle choisi par le métier (paramètres de facturation) que des brouillons
     * attendent. Sans rôle configuré : aucun e-mail (c'est le défaut). Ne propage jamais d'exception : les brouillons existent
     * déjà, seul l'avertissement est en défaut.
     *
     * @return faux si l'avertissement était demandé mais n'a pu être envoyé à personne
     */
    boolean notifyDrafts(ServiceAuthClient.TenantInfo tenant, String bearer, List<Map<String, Object>> drafts) {
        try {
            Map<String, Object> settings = billingClient.settings(bearer);
            Object role = settings == null ? null : settings.get("draftNotificationRole");
            if (role == null || String.valueOf(role).isBlank()) {
                return true;
            }
            List<ServiceAuthClient.Recipient> recipients = serviceAuthClient.recipients(tenant.id(), String.valueOf(role));
            if (recipients.isEmpty()) {
                log.error("[BATCH] Tenant {} : aucun utilisateur {} à prévenir pour {} brouillon(s)", tenant.slug(), role, drafts.size());
                return false;
            }
            Map<String, Object> vars = new HashMap<>();
            vars.put("count", String.valueOf(drafts.size()));
            vars.put("lines", drafts.stream().limit(MAX_MAIL_LINES).map(BillingDueJob::line).toList());
            vars.put("more", drafts.size() > MAX_MAIL_LINES ? "… et " + (drafts.size() - MAX_MAIL_LINES) + " autre(s)." : "");
            boolean delivered = false;
            for (ServiceAuthClient.Recipient r : recipients) {
                try {
                    Map<String, Object> request = new HashMap<>();
                    request.put("recipientEmail", r.email());
                    request.put("recipientUserId", r.userId().toString());
                    request.put("type", "BILLING_DRAFTS_CREATED");
                    request.put("subject", "[CliniTrak] " + drafts.size() + " brouillon(s) de facture à relire");
                    request.put("templateName", "billing-drafts-created");
            // Chemin interne ouvert au clic sur la notification dans l'application
            request.put("targetUrl", "/billing");
                    request.put("templateVars", vars);
                    notificationClient.sendNotification(bearer, request);
                    delivered = true;
                } catch (Exception ex) {
                    log.error("[BATCH] Avertissement brouillons non envoyé à un destinataire du tenant {} : {}", tenant.slug(), ex.getMessage());
                }
            }
            return delivered;
        } catch (Exception ex) {
            log.error("[BATCH] Avertissement brouillons en échec pour le tenant {} : {}", tenant.slug(), ex.getMessage());
            return false;
        }
    }

    private static String line(Map<String, Object> draft) {
        return draft.get("customerName") + " — " + draft.get("totalInclVat") + " " + draft.get("currency") + " TTC";
    }
}
