package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.entity.SponsorCUSLStudy;
import be.clinitrak.ctc.domain.repository.SponsorCUSLStudyRepository;
import be.clinitrak.ctc.dto.SponsorStudyCreateRequest;
import be.clinitrak.ctc.dto.SponsorStudyResponse;
import be.clinitrak.ctc.dto.SponsorStudyUpdateRequest;
import be.clinitrak.fields.CustomFields;
import be.clinitrak.ctc.exception.CtcException;
import be.clinitrak.ctc.mapper.CtcMapper;
import be.clinitrak.ctc.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Service métier pour la gestion des études sponsor CUSL.
 *
 * <p>Toutes les méthodes opèrent dans le contexte du tenant courant récupéré
 * via {@link TenantContext#getTenantId()}. Si le tenant n'est pas résolu,
 * une {@link CtcException} est levée immédiatement.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SponsorStudyService {

    private final SponsorCUSLStudyRepository repository;
    private final CtcMapper mapper;
    private final CustomFields customFields;

    /** Type d'objet des champs configurables du dossier CTC d'une étude. */
    public static final String OBJECT_TYPE = "CTC_STUDY";

    /** Convertit l'entité en réponse en ne gardant que les champs configurables lisibles par l'appelant. */
    private SponsorStudyResponse toResponse(SponsorCUSLStudy entity) {
        return mapper.toResponse(entity).withCustomFields(customFields.read(OBJECT_TYPE, entity.getCustomFields()));
    }

    /**
     * Retourne toutes les études sponsor actives du tenant courant.
     *
     * @param tenantId identifiant du tenant courant
     * @return liste des réponses d'études sponsor
     */
    public List<SponsorStudyResponse> getAll(String tenantId) {
        return repository.findByTenantIdAndDeletedFalse(tenantId)
            .stream()
            .map(this::toResponse)
            .collect(Collectors.toList());
    }

    /**
     * Crée une nouvelle entrée d'étude sponsor CUSL.
     *
     * <p>Le budget dépensé est initialisé à zéro et le statut réglementaire
     * à IN_PREPARATION par défaut.
     *
     * @param request  DTO de création de l'étude sponsor
     * @param tenantId identifiant du tenant courant
     * @return réponse complète de l'étude sponsor créée
     */
    @Transactional
    public SponsorStudyResponse create(SponsorStudyCreateRequest request, String tenantId) {
        SponsorCUSLStudy entity = new SponsorCUSLStudy();
        entity.setStudyId(request.studyId());
        entity.setProjectManagerId(request.projectManagerId());
        entity.setBudgetTotal(request.budgetTotal());
        entity.setBudgetSpent(BigDecimal.ZERO);
        entity.setTenantId(tenantId);
        entity.setCustomFields(new HashMap<>(customFields.write(OBJECT_TYPE, null, request.customFields())));

        SponsorCUSLStudy saved = repository.save(entity);
        log.info("Étude sponsor créée : {} pour studyId {} (tenant: {})",
            saved.getId(), saved.getStudyId(), tenantId);
        return toResponse(saved);
    }

    /**
     * Met à jour une étude sponsor du tenant courant.
     *
     * <p>Les champs configurables ne sont modifiés que si la requête en fournit ; sinon les valeurs stockées sont conservées.
     *
     * @param id       identifiant de l'entrée sponsor
     * @param request  DTO de mise à jour
     * @param tenantId identifiant du tenant courant
     * @return réponse mise à jour
     * @throws CtcException si l'entrée n'existe pas dans ce tenant
     */
    @Transactional
    public SponsorStudyResponse update(UUID id, SponsorStudyUpdateRequest request, String tenantId) {
        SponsorCUSLStudy entity = repository.findByIdAndTenantIdAndDeletedFalse(id, tenantId)
            .orElseThrow(() -> new CtcException("Étude sponsor introuvable", org.springframework.http.HttpStatus.NOT_FOUND));
        entity.setProjectManagerId(request.projectManagerId());
        entity.setBudgetTotal(request.budgetTotal());
        if (request.customFields() != null) {
            entity.setCustomFields(new HashMap<>(
                customFields.write(OBJECT_TYPE, entity.getCustomFields(), request.customFields())));
        }
        SponsorCUSLStudy saved = repository.save(entity);
        log.info("Étude sponsor mise à jour : {} (tenant: {})", saved.getId(), tenantId);
        return toResponse(saved);
    }
}
