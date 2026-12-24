package be.clinitrak.ethics.service;

import be.clinitrak.ethics.domain.entity.AnnualReport;
import be.clinitrak.ethics.domain.enums.AnnualReportStatus;
import be.clinitrak.ethics.domain.repository.AnnualReportRepository;
import be.clinitrak.ethics.dto.AnnualReportReminder;
import be.clinitrak.ethics.dto.AnnualReportResponse;
import be.clinitrak.ethics.exception.EthicsException;
import be.clinitrak.ethics.exception.EthicsNotFoundException;
import be.clinitrak.ethics.mapper.EthicsMapper;
import be.clinitrak.ethics.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Service métier pour la gestion des rapports annuels attendus par le Comité d'Éthique.
 *
 * <p>Des rappels automatiques sont envoyés à J-60, J-30 et J-0 (date dépassée)
 * via une tâche planifiée {@link #refreshOverdue()} (statut) et batch-service (envoi des rappels).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AnnualReportService {

    private final AnnualReportRepository annualReportRepository;
    private final EthicsMapper ethicsMapper;
    private final StudyReferenceService studyReferenceService;

    /**
     * Retourne les rapports annuels d'un tenant paginés, triés par date d'échéance croissante.
     *
     * @param pageable paramètres de pagination
     * @return page de réponses de rapports annuels
     * @throws EthicsException si le tenant courant n'est pas résolu
     */
    public Page<AnnualReportResponse> getReports(Pageable pageable) {
        UUID tenantId = resolveTenantId();
        return annualReportRepository.findByTenantIdOrderByDueDateAsc(tenantId, pageable)
            .map(this::toResponseWithDaysUntilDue);
    }

    /**
     * Retourne les rapports annuels dus dans les prochains X jours pour le tenant courant.
     *
     * @param daysAhead nombre de jours à l'avance (ex: 60 pour J-60)
     * @return liste des rapports dus dans la période, triée par date d'échéance
     * @throws EthicsException si le tenant courant n'est pas résolu
     */
    public List<AnnualReportResponse> getDueReports(int daysAhead) {
        UUID tenantId = resolveTenantId();
        LocalDate dueBefore = LocalDate.now().plusDays(daysAhead);
        return annualReportRepository.findDueReportsByTenant(tenantId, dueBefore)
            .stream()
            .map(this::toResponseWithDaysUntilDue)
            .collect(Collectors.toList());
    }

    /**
     * Crée un rapport annuel attendu pour une étude donnée.
     *
     * @param studyId  identifiant de l'étude
     * @param year     année du rapport
     * @param dueDate  date d'échéance pour la soumission
     * @return réponse complète du rapport créé
     * @throws EthicsException si un rapport existe déjà pour cette étude/année/tenant
     */
    @Transactional
    public AnnualReportResponse createReport(UUID studyId, int year, LocalDate dueDate) {
        UUID tenantId = resolveTenantId();
        studyReferenceService.requireKnownStudy(studyId);

        if (annualReportRepository.existsByStudyIdAndReportYearAndTenantId(studyId, year, tenantId)) {
            throw new EthicsException("Un rapport annuel existe déjà pour l'étude " + studyId + " en " + year);
        }

        AnnualReport report = new AnnualReport();
        report.setTenantId(tenantId);
        report.setStudyId(studyId);
        report.setReportYear(year);
        report.setDueDate(dueDate);
        report.setStatus(AnnualReportStatus.PENDING);

        AnnualReport saved = annualReportRepository.save(report);
        log.info("Rapport annuel {} créé pour étude {} (échéance: {}, tenant: {})",
            year, studyId, dueDate, tenantId);

        return toResponseWithDaysUntilDue(saved);
    }

    /**
     * Marque un rapport annuel comme reçu par le secrétariat CE.
     *
     * @param reportId     identifiant du rapport
     * @param receivedDate date de réception effective
     * @return réponse mise à jour du rapport
     * @throws EthicsNotFoundException si le rapport n'existe pas
     * @throws EthicsException         si le tenant courant n'est pas résolu
     */
    @Transactional
    public AnnualReportResponse markReceived(UUID reportId, LocalDate receivedDate) {
        UUID tenantId = resolveTenantId();
        AnnualReport report = annualReportRepository.findById(reportId)
            .filter(r -> tenantId.equals(r.getTenantId()) && !r.isDeleted())
            .orElseThrow(() -> new EthicsNotFoundException("Rapport annuel", reportId));

        if (report.getStatus() != AnnualReportStatus.PENDING && report.getStatus() != AnnualReportStatus.OVERDUE) {
            throw new EthicsException("Rapport annuel déjà au statut " + report.getStatus()
                + " : réception impossible", org.springframework.http.HttpStatus.CONFLICT);
        }
        report.setReceivedDate(receivedDate);
        report.setStatus(AnnualReportStatus.RECEIVED);

        AnnualReport saved = annualReportRepository.save(report);
        log.info("Rapport annuel {} marqué comme reçu le {} (tenant: {})", reportId, receivedDate, tenantId);

        return toResponseWithDaysUntilDue(saved);
    }

    /**
     * Marque un rapport reçu comme examiné ({@code REVIEWED}) ou un rapport attendu comme dispensé
     * ({@code WAIVED}). Les autres statuts se posent automatiquement (échéance) ou par
     * {@link #markReceived}.
     *
     * @param reportId identifiant du rapport
     * @param target   {@code REVIEWED} (depuis {@code RECEIVED}) ou {@code WAIVED} (depuis {@code PENDING}/{@code OVERDUE})
     * @return rapport mis à jour
     * @throws EthicsNotFoundException si le rapport n'existe pas
     * @throws EthicsException         400 si le statut cible n'est pas permis, 409 si la transition est impossible
     */
    @Transactional
    public AnnualReportResponse updateStatus(UUID reportId, AnnualReportStatus target) {
        UUID tenantId = resolveTenantId();
        AnnualReport report = annualReportRepository.findById(reportId)
            .filter(r -> tenantId.equals(r.getTenantId()) && !r.isDeleted())
            .orElseThrow(() -> new EthicsNotFoundException("Rapport annuel", reportId));

        AnnualReportStatus current = report.getStatus();
        boolean allowed = switch (target) {
            case REVIEWED -> current == AnnualReportStatus.RECEIVED;
            case WAIVED -> current == AnnualReportStatus.PENDING || current == AnnualReportStatus.OVERDUE;
            default -> throw new EthicsException("Statut cible non permis : " + target + " (REVIEWED ou WAIVED)");
        };
        if (!allowed) {
            throw new EthicsException("Transition impossible : " + current + " → " + target,
                org.springframework.http.HttpStatus.CONFLICT);
        }
        report.setStatus(target);
        AnnualReport saved = annualReportRepository.save(report);
        log.info("Rapport annuel {} : {} → {} (tenant: {})", reportId, current, target, tenantId);
        return toResponseWithDaysUntilDue(saved);
    }

    /** Seuil de rappel « J-60 » : échéance dans 31 à 60 jours. */
    public static final String THRESHOLD_60 = "J-60";
    /** Seuil de rappel « J-30 » : échéance dans 0 à 30 jours. */
    public static final String THRESHOLD_30 = "J-30";
    /** Seuil de rappel « J-0 » : échéance dépassée. */
    public static final String THRESHOLD_0 = "J-0";

    /**
     * Passe en OVERDUE, pour tous les tenants, les rapports PENDING dont l'échéance est dépassée. Tâche
     * quotidienne (8h) : elle ne touche qu'au statut, l'envoi des rappels est piloté par batch-service.
     *
     * @return nombre de rapports passés en retard
     */
    @Scheduled(cron = "0 0 8 * * ?")
    @Transactional
    public int refreshOverdue() {
        List<AnnualReport> late = annualReportRepository.findByStatusAndDueDateBeforeAndDeletedFalse(
            AnnualReportStatus.PENDING, LocalDate.now());
        for (AnnualReport report : late) {
            report.setStatus(AnnualReportStatus.OVERDUE);
            annualReportRepository.save(report);
            log.info("Rapport annuel {} passé en OVERDUE (étude: {}, échéance: {})",
                report.getId(), report.getStudyId(), report.getDueDate());
        }
        return late.size();
    }

    /**
     * Rappels à envoyer pour le tenant courant, sans rien modifier : J-60 (échéance dans 31 à 60 jours),
     * J-30 (0 à 30 jours) et J-0 (en retard), chacun une seule fois. Robuste à une interruption : un rappel
     * manqué est rattrapé dès que le rapport est dans la fenêtre suivante.
     *
     * @return rappels en attente d'envoi
     */
    @Transactional(readOnly = true)
    public List<AnnualReportReminder> pendingReminders() {
        UUID tenantId = resolveTenantId();
        LocalDate today = LocalDate.now();
        List<AnnualReportReminder> out = new java.util.ArrayList<>();
        for (AnnualReport r : annualReportRepository.findOpenByTenant(tenantId)) {
            long days = ChronoUnit.DAYS.between(today, r.getDueDate());
            String threshold = null;
            if (days < 0) {
                threshold = r.isReminderSent0() ? null : THRESHOLD_0;
            } else if (days <= 30) {
                threshold = r.isReminderSent30() ? null : THRESHOLD_30;
            } else if (days <= 60) {
                threshold = r.isReminderSent60() ? null : THRESHOLD_60;
            }
            if (threshold != null) {
                var info = studyReferenceService.findInfo(r.getStudyId());
                out.add(new AnnualReportReminder(r.getId(), r.getStudyId(), info.map(i -> i.studyNumber()).orElse(null),
                    info.map(i -> i.title()).orElse(null), r.getReportYear(), r.getDueDate(), days, threshold));
            }
        }
        return out;
    }

    /**
     * Enregistre qu'un rappel a été envoyé (appelé par batch-service après l'envoi réussi).
     *
     * @param reportId  rapport annuel
     * @param threshold {@link #THRESHOLD_60}, {@link #THRESHOLD_30} ou {@link #THRESHOLD_0}
     * @throws EthicsNotFoundException si le rapport n'existe pas pour ce tenant
     * @throws EthicsException         400 si le seuil est inconnu
     */
    @Transactional
    public void markReminderSent(UUID reportId, String threshold) {
        AnnualReport report = annualReportRepository.findById(reportId)
            .filter(r -> !r.isDeleted() && resolveTenantId().equals(r.getTenantId()))
            .orElseThrow(() -> new EthicsNotFoundException("Rapport annuel", reportId));
        switch (threshold) {
            case THRESHOLD_60 -> report.setReminderSent60(true);
            case THRESHOLD_30 -> report.setReminderSent30(true);
            case THRESHOLD_0 -> report.setReminderSent0(true);
            default -> throw new EthicsException("Seuil de rappel inconnu : " + threshold);
        }
        report.setLastReminderDate(LocalDate.now());
        annualReportRepository.save(report);
    }

    // ----------------------------------------------------------------
    // Méthodes utilitaires privées
    // ----------------------------------------------------------------

    /**
     * Convertit un rapport annuel en réponse en calculant le nombre de jours restants.
     *
     * @param report entité AnnualReport
     * @return DTO AnnualReportResponse avec daysUntilDue calculé
     */
    private AnnualReportResponse toResponseWithDaysUntilDue(AnnualReport report) {
        long daysUntilDue = ChronoUnit.DAYS.between(LocalDate.now(), report.getDueDate());
        AnnualReportResponse base = ethicsMapper.toAnnualReportResponse(report);
        return new AnnualReportResponse(
            base.id(), base.tenantId(), base.studyId(), base.reportYear(),
            base.dueDate(), base.receivedDate(), base.status(), base.statusLabel(),
            base.reminderSent60(), base.reminderSent30(), base.reminderSent0(),
            base.lastReminderDate(), base.notes(), daysUntilDue
        );
    }

    /**
     * Résout l'UUID du tenant courant depuis le {@link TenantContext}.
     *
     * @return UUID du tenant
     * @throws EthicsException si le tenant n'est pas résolu
     */
    private UUID resolveTenantId() {
        String tenantStr = TenantContext.getTenantId();
        if (tenantStr == null || tenantStr.isBlank()) {
            throw new EthicsException("Tenant non résolu — vérifiez le header X-Tenant-ID ou le token JWT");
        }
        try {
            return UUID.fromString(tenantStr);
        } catch (IllegalArgumentException e) {
            throw new EthicsException("Identifiant de tenant invalide : " + tenantStr);
        }
    }
}
