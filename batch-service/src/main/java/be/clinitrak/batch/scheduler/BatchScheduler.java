package be.clinitrak.batch.scheduler;

import be.clinitrak.batch.job.BillingDueJob;
import be.clinitrak.batch.job.ExportScheduleJob;
import be.clinitrak.batch.job.NightlyReminderJob;
import be.clinitrak.batch.job.WeeklyReportJob;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.parameters.JobParameters;
import org.springframework.batch.core.job.parameters.JobParametersBuilder;
import org.springframework.batch.core.launch.JobLauncher;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Planificateur des jobs Spring Batch du batch-service.
 * Chaque méthode déclenche son job selon une expression cron configurée.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class BatchScheduler {

    private final JobLauncher jobLauncher;
    private final BatchJobsProperties jobsProperties;

    @Qualifier(NightlyReminderJob.JOB_NAME)
    private final Job nightlyReminderJob;

    @Qualifier(WeeklyReportJob.JOB_NAME)
    private final Job weeklyReportJob;

    @Qualifier(BillingDueJob.JOB_NAME)
    private final Job billingDueJob;

    @Qualifier(ExportScheduleJob.JOB_NAME)
    private final Job exportScheduleJob;

    /**
     * Exécute le job de rappel nocturne chaque nuit à 2h00.
     * Envoie des rappels pour les rapports annuels et soumissions imminentes.
     */
    @Scheduled(cron = "0 0 2 * * *")
    public void runNightlyReminder() {
        log.info("[BATCH-SCHEDULER] Déclenchement du job de rappel nocturne");
        if (!jobsProperties.nightlyReminder()) {
            log.info("[BATCH-SCHEDULER] Job '{}' désactivé (clinitrak.batch.jobs)", NightlyReminderJob.JOB_NAME);
            return;
        }
        launchJob(nightlyReminderJob, NightlyReminderJob.JOB_NAME);
    }

    /**
     * Exécute le job de rapport hebdomadaire chaque lundi à 6h00.
     * Consolide les alertes de stock et envoie le rapport aux pharmaciens.
     */
    @Scheduled(cron = "0 0 6 * * MON")
    public void runWeeklyReport() {
        log.info("[BATCH-SCHEDULER] Déclenchement du job de rapport hebdomadaire");
        if (!jobsProperties.weeklyReport()) {
            log.info("[BATCH-SCHEDULER] Job '{}' désactivé (clinitrak.batch.jobs)", WeeklyReportJob.JOB_NAME);
            return;
        }
        launchJob(weeklyReportJob, WeeklyReportJob.JOB_NAME);
    }

    /**
     * Exécute chaque jour à 4h00 la génération des brouillons d'échéances de facturation dues.
     */
    @Scheduled(cron = "0 0 4 * * *")
    public void runBillingDue() {
        log.info("[BATCH-SCHEDULER] Déclenchement du job des échéances de facturation");
        if (!jobsProperties.billingDue()) {
            log.info("[BATCH-SCHEDULER] Job '{}' désactivé (clinitrak.batch.jobs)", BillingDueJob.JOB_NAME);
            return;
        }
        launchJob(billingDueJob, BillingDueJob.JOB_NAME);
    }

    /**
     * Exécute chaque jour à 4h30 les envois d'export comptable planifiés dus (après la génération des brouillons de 4h00).
     */
    @Scheduled(cron = "0 30 4 * * *")
    public void runExportSchedule() {
        log.info("[BATCH-SCHEDULER] Déclenchement du job des envois d'export planifiés");
        if (!jobsProperties.exportSchedule()) {
            log.info("[BATCH-SCHEDULER] Job '{}' désactivé (clinitrak.batch.jobs)", ExportScheduleJob.JOB_NAME);
            return;
        }
        launchJob(exportScheduleJob, ExportScheduleJob.JOB_NAME);
    }

    /**
     * Lance un job Spring Batch avec des paramètres d'exécution uniques (timestamp).
     * L'unicité du timestamp garantit que le même job peut être relancé plusieurs fois.
     *
     * @param job     le job Spring Batch à exécuter
     * @param jobName nom du job pour le logging
     */
    public void launchJob(Job job, String jobName) {
        try {
            JobParameters params = new JobParametersBuilder()
                    .addLong("run.id", System.currentTimeMillis())
                    .toJobParameters();
            jobLauncher.run(job, params);
            log.info("[BATCH-SCHEDULER] Job '{}' démarré avec succès", jobName);
        } catch (Exception ex) {
            log.error("[BATCH-SCHEDULER] Erreur lors du démarrage du job '{}' : {}", jobName, ex.getMessage(), ex);
        }
    }
}
