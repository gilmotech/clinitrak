package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.entity.StatisticsRequest;
import be.clinitrak.ctc.domain.enums.StatisticsStatus;
import be.clinitrak.ctc.domain.repository.StatisticsRequestRepository;
import be.clinitrak.ctc.dto.StatisticsRequestCreateRequest;
import be.clinitrak.ctc.dto.StatisticsRequestResponse;
import be.clinitrak.ctc.exception.CtcException;
import be.clinitrak.ctc.mapper.CtcMapper;
import be.clinitrak.ctc.tenant.TenantContext;
import be.clinitrak.ctc.dto.StatisticsRequestUpdateRequest;
import be.clinitrak.ctc.dto.StatisticsStatusRequest;
import be.clinitrak.ctc.exception.CtcNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Service métier pour la gestion des demandes d'analyses statistiques CTC.
 *
 * <p>Toutes les méthodes opèrent dans le contexte du tenant courant récupéré
 * via {@link TenantContext#getTenantId()}. Si le tenant n'est pas résolu,
 * une {@link CtcException} est levée immédiatement.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StatisticsRequestService {

    private final StatisticsRequestRepository repository;
    private final CtcMapper mapper;

    /**
     * Retourne toutes les demandes statistiques actives du tenant courant.
     *
     * @param tenantId identifiant du tenant courant
     * @return liste des réponses de demandes statistiques
     */
    public List<StatisticsRequestResponse> getAll(String tenantId) {
        return repository.findByTenantIdAndDeletedFalse(tenantId)
            .stream()
            .map(mapper::toResponse)
            .collect(Collectors.toList());
    }

    /**
     * Crée une nouvelle demande statistique avec statut PENDING et date du jour.
     *
     * @param request  DTO de création de la demande
     * @param tenantId identifiant du tenant courant
     * @return réponse complète de la demande créée
     */
    @Transactional
    public StatisticsRequestResponse create(StatisticsRequestCreateRequest request, String tenantId) {
        StatisticsRequest entity = new StatisticsRequest();
        entity.setStudyId(request.studyId());
        entity.setRequestDate(LocalDate.now());
        entity.setRequestorName(request.requestorName());
        entity.setDeadline(request.deadline());
        entity.setAnalysisType(request.analysisType());
        entity.setDataFormat(request.dataFormat());
        entity.setStatus(StatisticsStatus.PENDING);
        entity.setTenantId(tenantId);

        StatisticsRequest saved = repository.save(entity);
        log.info("Demande statistique créée : {} pour étude {} (tenant: {})",
            saved.getId(), saved.getStudyId(), tenantId);
        return mapper.toResponse(saved);
    }

    private static final Set<StatisticsStatus> TERMINAL = Set.of(StatisticsStatus.DELIVERED, StatisticsStatus.CANCELLED);
    private static final Set<StatisticsStatus> IMMUTABLE = Set.of(StatisticsStatus.DELIVERED, StatisticsStatus.CANCELLED);

    /**
     * Modifie les champs éditables (Demande statistique), sans toucher au statut.
     *
     * @param id       identifiant
     * @param request  nouvelles valeurs
     * @param tenantId identifiant du tenant courant
     * @return objet mis à jour
     * @throws be.clinitrak.ctc.exception.CtcNotFoundException si introuvable dans ce tenant
     * @throws CtcException 409 si le statut interdit la modification
     */
    @Transactional
    public StatisticsRequestResponse update(UUID id, StatisticsRequestUpdateRequest request, String tenantId) {
        StatisticsRequest entity = findOrThrow(id, tenantId);
        StatusRules.assertEditable(entity.getStatus(), IMMUTABLE, "Demande statistique");
        entity.setRequestorName(request.requestorName());
        entity.setDeadline(request.deadline());
        entity.setAnalysisType(request.analysisType());
        entity.setDataFormat(request.dataFormat());
        log.info("Demande statistique modifié(e) : {} (tenant: {})", id, tenantId);
        return mapper.toResponse(repository.save(entity));
    }

    /**
     * Change le statut (Demande statistique). Un statut terminal est définitif.
     *
     * @param id       identifiant
     * @param request  nouveau statut
     * @param tenantId identifiant du tenant courant
     * @return objet mis à jour
     * @throws be.clinitrak.ctc.exception.CtcNotFoundException si introuvable dans ce tenant
     * @throws CtcException 409 si le statut courant est terminal
     */
    @Transactional
    public StatisticsRequestResponse updateStatus(UUID id, StatisticsStatusRequest request, String tenantId) {
        StatisticsRequest entity = findOrThrow(id, tenantId);
        if (StatusRules.check(entity.getStatus(), request.status(), TERMINAL, "Demande statistique")) {
            entity.setStatus(request.status());
            if (request.status() == StatisticsStatus.DELIVERED) {
                entity.setDeliveredDate(LocalDate.now());
            }
        }
        log.info("Statut Demande statistique {} : {} (tenant: {})", id, request.status(), tenantId);
        return mapper.toResponse(repository.save(entity));
    }

    /**
     * Supprime logiquement l'objet (Demande statistique).
     *
     * @param id       identifiant
     * @param tenantId identifiant du tenant courant
     * @throws be.clinitrak.ctc.exception.CtcNotFoundException si introuvable dans ce tenant
     */
    @Transactional
    public void delete(UUID id, String tenantId) {
        StatisticsRequest entity = findOrThrow(id, tenantId);
        entity.setDeleted(true);
        repository.save(entity);
        log.info("Demande statistique supprimé(e) : {} (tenant: {})", id, tenantId);
    }

    private StatisticsRequest findOrThrow(UUID id, String tenantId) {
        return repository.findByIdAndTenantIdAndDeletedFalse(id, tenantId)
            .orElseThrow(() -> new CtcNotFoundException("Demande statistique", id));
    }
}
