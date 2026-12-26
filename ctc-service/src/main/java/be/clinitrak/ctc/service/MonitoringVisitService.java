package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.entity.MonitoringVisit;
import be.clinitrak.ctc.domain.enums.VisitStatus;
import be.clinitrak.ctc.domain.repository.MonitoringVisitRepository;
import be.clinitrak.ctc.dto.MonitoringVisitCreateRequest;
import be.clinitrak.ctc.dto.MonitoringVisitResponse;
import be.clinitrak.ctc.exception.CtcException;
import be.clinitrak.ctc.mapper.CtcMapper;
import be.clinitrak.ctc.tenant.TenantContext;
import be.clinitrak.ctc.dto.MonitoringVisitUpdateRequest;
import be.clinitrak.ctc.dto.VisitStatusRequest;
import be.clinitrak.ctc.exception.CtcNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Service métier pour la gestion des visites de monitoring CTC.
 *
 * <p>Toutes les méthodes opèrent dans le contexte du tenant courant récupéré
 * via {@link TenantContext#getTenantId()}. Si le tenant n'est pas résolu,
 * une {@link CtcException} est levée immédiatement.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MonitoringVisitService {

    private final MonitoringVisitRepository repository;
    private final CtcMapper mapper;

    /**
     * Retourne toutes les visites de monitoring actives du tenant courant.
     *
     * @param tenantId identifiant du tenant courant
     * @return liste des réponses de visites de monitoring
     */
    public List<MonitoringVisitResponse> getAll(String tenantId) {
        return repository.findByTenantIdAndDeletedFalse(tenantId)
            .stream()
            .map(mapper::toResponse)
            .collect(Collectors.toList());
    }

    /**
     * Crée une nouvelle visite de monitoring avec statut PLANNED.
     *
     * @param request  DTO de création de la visite
     * @param tenantId identifiant du tenant courant
     * @return réponse complète de la visite créée
     */
    @Transactional
    public MonitoringVisitResponse create(MonitoringVisitCreateRequest request, String tenantId) {
        MonitoringVisit entity = new MonitoringVisit();
        entity.setStudyId(request.studyId());
        entity.setVisitDate(request.visitDate());
        entity.setVisitType(request.visitType());
        entity.setMonitorName(request.monitorName());
        entity.setCorrectionDeadline(request.correctionDeadline());
        entity.setStatus(VisitStatus.PLANNED);
        entity.setTenantId(tenantId);

        MonitoringVisit saved = repository.save(entity);
        log.info("Visite de monitoring créée : {} pour étude {} (tenant: {})",
            saved.getId(), saved.getStudyId(), tenantId);
        return mapper.toResponse(saved);
    }

    private static final Set<VisitStatus> TERMINAL = Set.of(VisitStatus.COMPLETED, VisitStatus.CANCELLED);
    private static final Set<VisitStatus> IMMUTABLE = Set.of(VisitStatus.CANCELLED);

    /**
     * Modifie les champs éditables (Visite de monitoring), sans toucher au statut.
     *
     * @param id       identifiant
     * @param request  nouvelles valeurs
     * @param tenantId identifiant du tenant courant
     * @return objet mis à jour
     * @throws be.clinitrak.ctc.exception.CtcNotFoundException si introuvable dans ce tenant
     * @throws CtcException 409 si le statut interdit la modification
     */
    @Transactional
    public MonitoringVisitResponse update(UUID id, MonitoringVisitUpdateRequest request, String tenantId) {
        MonitoringVisit entity = findOrThrow(id, tenantId);
        StatusRules.assertEditable(entity.getStatus(), IMMUTABLE, "Visite de monitoring");
        entity.setVisitDate(request.visitDate());
        entity.setVisitType(request.visitType());
        entity.setMonitorName(request.monitorName());
        entity.setFindings(request.findings());
        entity.setCorrectionDeadline(request.correctionDeadline());
        entity.setReport(request.report());
        log.info("Visite de monitoring modifié(e) : {} (tenant: {})", id, tenantId);
        return mapper.toResponse(repository.save(entity));
    }

    /**
     * Change le statut (Visite de monitoring). Un statut terminal est définitif.
     *
     * @param id       identifiant
     * @param request  nouveau statut
     * @param tenantId identifiant du tenant courant
     * @return objet mis à jour
     * @throws be.clinitrak.ctc.exception.CtcNotFoundException si introuvable dans ce tenant
     * @throws CtcException 409 si le statut courant est terminal
     */
    @Transactional
    public MonitoringVisitResponse updateStatus(UUID id, VisitStatusRequest request, String tenantId) {
        MonitoringVisit entity = findOrThrow(id, tenantId);
        if (StatusRules.check(entity.getStatus(), request.status(), TERMINAL, "Visite de monitoring")) {
            entity.setStatus(request.status());

        }
        log.info("Statut Visite de monitoring {} : {} (tenant: {})", id, request.status(), tenantId);
        return mapper.toResponse(repository.save(entity));
    }

    /**
     * Supprime logiquement l'objet (Visite de monitoring).
     *
     * @param id       identifiant
     * @param tenantId identifiant du tenant courant
     * @throws be.clinitrak.ctc.exception.CtcNotFoundException si introuvable dans ce tenant
     */
    @Transactional
    public void delete(UUID id, String tenantId) {
        MonitoringVisit entity = findOrThrow(id, tenantId);
        entity.setDeleted(true);
        repository.save(entity);
        log.info("Visite de monitoring supprimé(e) : {} (tenant: {})", id, tenantId);
    }

    private MonitoringVisit findOrThrow(UUID id, String tenantId) {
        return repository.findByIdAndTenantIdAndDeletedFalse(id, tenantId)
            .orElseThrow(() -> new CtcNotFoundException("Visite de monitoring", id));
    }
}
