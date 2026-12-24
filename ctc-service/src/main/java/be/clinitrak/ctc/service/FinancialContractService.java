package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.entity.FinancialContract;
import be.clinitrak.ctc.domain.enums.ContractStatus;
import be.clinitrak.ctc.domain.enums.Currency;
import be.clinitrak.ctc.domain.repository.FinancialContractRepository;
import be.clinitrak.ctc.dto.FinancialContractCreateRequest;
import be.clinitrak.ctc.dto.FinancialContractResponse;
import be.clinitrak.ctc.exception.CtcException;
import be.clinitrak.ctc.mapper.CtcMapper;
import be.clinitrak.ctc.tenant.TenantContext;
import be.clinitrak.ctc.dto.FinancialContractUpdateRequest;
import be.clinitrak.ctc.dto.ContractStatusRequest;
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
 * Service métier pour la gestion des contrats financiers CTC.
 *
 * <p>Toutes les méthodes opèrent dans le contexte du tenant courant récupéré
 * via {@link TenantContext#getTenantId()}. Si le tenant n'est pas résolu,
 * une {@link CtcException} est levée immédiatement.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class FinancialContractService {

    private final FinancialContractRepository repository;
    private final CtcMapper mapper;

    /**
     * Retourne tous les contrats financiers actifs du tenant courant.
     *
     * @param tenantId identifiant du tenant courant
     * @return liste des réponses de contrats financiers
     */
    public List<FinancialContractResponse> getAll(String tenantId) {
        return repository.findByTenantIdAndDeletedFalse(tenantId)
            .stream()
            .map(mapper::toResponse)
            .collect(Collectors.toList());
    }

    /**
     * Retourne un contrat financier du tenant courant.
     *
     * @param id       identifiant du contrat
     * @param tenantId identifiant du tenant courant
     * @return le contrat
     * @throws be.clinitrak.ctc.exception.CtcNotFoundException si introuvable dans ce tenant
     */
    public FinancialContractResponse getById(UUID id, String tenantId) {
        return mapper.toResponse(findOrThrow(id, tenantId));
    }

    /**
     * Crée un nouveau contrat financier avec statut DRAFT.
     *
     * <p>Si aucune devise n'est fournie, EUR est utilisée par défaut.
     *
     * @param request  DTO de création du contrat
     * @param tenantId identifiant du tenant courant
     * @return réponse complète du contrat créé
     */
    @Transactional
    public FinancialContractResponse create(FinancialContractCreateRequest request, String tenantId) {
        FinancialContract entity = new FinancialContract();
        entity.setStudyId(request.studyId());
        entity.setContractType(request.contractType());
        entity.setContractDate(request.contractDate());
        entity.setAmount(request.amount());
        entity.setCurrency(request.currency() != null ? request.currency() : Currency.EUR);
        entity.setBillingSchedule(request.billingSchedule());
        entity.setPaymentTerms(request.paymentTerms());
        entity.setStatus(ContractStatus.DRAFT);
        entity.setTenantId(tenantId);

        FinancialContract saved = repository.save(entity);
        log.info("Contrat financier créé : {} pour étude {} (tenant: {})",
            saved.getId(), saved.getStudyId(), tenantId);
        return mapper.toResponse(saved);
    }

    private static final Set<ContractStatus> TERMINAL = Set.of(ContractStatus.COMPLETED, ContractStatus.CANCELLED);
    private static final Set<ContractStatus> IMMUTABLE = Set.of(ContractStatus.COMPLETED, ContractStatus.CANCELLED);

    /**
     * Modifie les champs éditables (Contrat financier), sans toucher au statut.
     *
     * @param id       identifiant
     * @param request  nouvelles valeurs
     * @param tenantId identifiant du tenant courant
     * @return objet mis à jour
     * @throws be.clinitrak.ctc.exception.CtcNotFoundException si introuvable dans ce tenant
     * @throws CtcException 409 si le statut interdit la modification
     */
    @Transactional
    public FinancialContractResponse update(UUID id, FinancialContractUpdateRequest request, String tenantId) {
        FinancialContract entity = findOrThrow(id, tenantId);
        StatusRules.assertEditable(entity.getStatus(), IMMUTABLE, "Contrat financier");
        entity.setContractType(request.contractType());
        entity.setContractDate(request.contractDate());
        entity.setAmount(request.amount());
        entity.setCurrency(request.currency() != null ? request.currency() : Currency.EUR);
        entity.setBillingSchedule(request.billingSchedule());
        entity.setPaymentTerms(request.paymentTerms());
        log.info("Contrat financier modifié(e) : {} (tenant: {})", id, tenantId);
        return mapper.toResponse(repository.save(entity));
    }

    /**
     * Change le statut (Contrat financier). Un statut terminal est définitif.
     *
     * @param id       identifiant
     * @param request  nouveau statut
     * @param tenantId identifiant du tenant courant
     * @return objet mis à jour
     * @throws be.clinitrak.ctc.exception.CtcNotFoundException si introuvable dans ce tenant
     * @throws CtcException 409 si le statut courant est terminal
     */
    @Transactional
    public FinancialContractResponse updateStatus(UUID id, ContractStatusRequest request, String tenantId) {
        FinancialContract entity = findOrThrow(id, tenantId);
        if (StatusRules.check(entity.getStatus(), request.status(), TERMINAL, "Contrat financier")) {
            entity.setStatus(request.status());

        }
        log.info("Statut Contrat financier {} : {} (tenant: {})", id, request.status(), tenantId);
        return mapper.toResponse(repository.save(entity));
    }

    /**
     * Supprime logiquement l'objet (Contrat financier).
     *
     * @param id       identifiant
     * @param tenantId identifiant du tenant courant
     * @throws be.clinitrak.ctc.exception.CtcNotFoundException si introuvable dans ce tenant
     */
    @Transactional
    public void delete(UUID id, String tenantId) {
        FinancialContract entity = findOrThrow(id, tenantId);
        entity.setDeleted(true);
        repository.save(entity);
        log.info("Contrat financier supprimé(e) : {} (tenant: {})", id, tenantId);
    }

    private FinancialContract findOrThrow(UUID id, String tenantId) {
        return repository.findByIdAndTenantIdAndDeletedFalse(id, tenantId)
            .orElseThrow(() -> new CtcNotFoundException("Contrat financier", id));
    }
}
