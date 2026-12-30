package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.entity.QualityEvent;
import be.clinitrak.ctc.domain.enums.EventStatus;
import be.clinitrak.ctc.domain.repository.QualityEventRepository;
import be.clinitrak.ctc.dto.QualityEventCreateRequest;
import be.clinitrak.ctc.dto.QualityEventResponse;
import be.clinitrak.ctc.exception.CtcException;
import be.clinitrak.ctc.mapper.CtcMapper;
import be.clinitrak.ctc.tenant.TenantContext;
import be.clinitrak.ctc.dto.QualityEventUpdateRequest;
import be.clinitrak.ctc.dto.EventStatusRequest;
import be.clinitrak.ctc.exception.CtcNotFoundException;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Service métier pour la gestion des événements qualité CTC.
 *
 * <p>Toutes les méthodes opèrent dans le contexte du tenant courant récupéré
 * via {@link TenantContext#getTenantId()}. Si le tenant n'est pas résolu,
 * une {@link CtcException} est levée immédiatement.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class QualityEventService {

    private final QualityEventRepository repository;
    private final CtcMapper mapper;

    /**
     * Retourne tous les événements qualité actifs du tenant courant.
     *
     * @param tenantId identifiant du tenant courant
     * @return liste des réponses d'événements qualité
     */
    public List<QualityEventResponse> getAll(String tenantId) {
        return repository.findByTenantIdAndDeletedFalse(tenantId)
            .stream()
            .map(mapper::toResponse)
            .collect(Collectors.toList());
    }

    /**
     * Crée un nouvel événement qualité avec statut OPEN.
     *
     * @param request  DTO de création de l'événement
     * @param tenantId identifiant du tenant courant
     * @return réponse complète de l'événement créé
     */
    @Transactional
    public QualityEventResponse create(QualityEventCreateRequest request, String tenantId) {
        QualityEvent entity = new QualityEvent();
        entity.setStudyId(request.studyId());
        entity.setEventType(request.eventType());
        entity.setEventDate(request.eventDate());
        entity.setSeverity(request.severity());
        entity.setDescription(request.description());
        entity.setStatus(EventStatus.OPEN);
        entity.setTenantId(tenantId);

        QualityEvent saved = repository.save(entity);
        log.info("Événement qualité créé : {} de type {} (tenant: {})",
            saved.getId(), saved.getEventType(), tenantId);
        return mapper.toResponse(saved);
    }

    private static final Set<EventStatus> TERMINAL = Set.of(EventStatus.CLOSED, EventStatus.CANCELLED);
    private static final Set<EventStatus> IMMUTABLE = Set.of(EventStatus.CLOSED, EventStatus.CANCELLED);

    /**
     * Modifie les champs éditables (Événement qualité), sans toucher au statut.
     *
     * @param id       identifiant
     * @param request  nouvelles valeurs
     * @param tenantId identifiant du tenant courant
     * @return objet mis à jour
     * @throws be.clinitrak.ctc.exception.CtcNotFoundException si introuvable dans ce tenant
     * @throws CtcException 409 si le statut interdit la modification
     */
    @Transactional
    public QualityEventResponse update(UUID id, QualityEventUpdateRequest request, String tenantId) {
        QualityEvent entity = findOrThrow(id, tenantId);
        StatusRules.assertEditable(entity.getStatus(), IMMUTABLE, "Événement qualité");
        entity.setEventType(request.eventType());
        entity.setEventDate(request.eventDate());
        entity.setSeverity(request.severity());
        entity.setDescription(request.description());
        entity.setRootCause(request.rootCause());
        entity.setCorrectiveAction(request.correctiveAction());
        log.info("Événement qualité modifié(e) : {} (tenant: {})", id, tenantId);
        return mapper.toResponse(repository.save(entity));
    }

    /**
     * Change le statut (Événement qualité). Un statut terminal est définitif.
     *
     * @param id       identifiant
     * @param request  nouveau statut
     * @param tenantId identifiant du tenant courant
     * @return objet mis à jour
     * @throws be.clinitrak.ctc.exception.CtcNotFoundException si introuvable dans ce tenant
     * @throws CtcException 409 si le statut courant est terminal
     */
    @Transactional
    public QualityEventResponse updateStatus(UUID id, EventStatusRequest request, String tenantId) {
        QualityEvent entity = findOrThrow(id, tenantId);
        if (StatusRules.check(entity.getStatus(), request.status(), TERMINAL, "Événement qualité")) {
            entity.setStatus(request.status());
            if (request.status() == EventStatus.CLOSED) {
                entity.setClosureDate(LocalDate.now());
            }
        }
        log.info("Statut Événement qualité {} : {} (tenant: {})", id, request.status(), tenantId);
        return mapper.toResponse(repository.save(entity));
    }

    /**
     * Supprime logiquement l'objet (Événement qualité).
     *
     * @param id       identifiant
     * @param tenantId identifiant du tenant courant
     * @throws be.clinitrak.ctc.exception.CtcNotFoundException si introuvable dans ce tenant
     */
    @Transactional
    public void delete(UUID id, String tenantId) {
        QualityEvent entity = findOrThrow(id, tenantId);
        entity.setDeleted(true);
        repository.save(entity);
        log.info("Événement qualité supprimé(e) : {} (tenant: {})", id, tenantId);
    }

    private QualityEvent findOrThrow(UUID id, String tenantId) {
        return repository.findByIdAndTenantIdAndDeletedFalse(id, tenantId)
            .orElseThrow(() -> new CtcNotFoundException("Événement qualité", id));
    }
}
