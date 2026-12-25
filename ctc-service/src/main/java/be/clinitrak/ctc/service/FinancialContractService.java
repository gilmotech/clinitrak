package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.entity.ContractInstallment;
import be.clinitrak.ctc.domain.entity.FinancialContract;
import be.clinitrak.ctc.dto.BillingPlanRequest;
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
     * Identifiants des contrats <b>actifs</b> du tenant qui ont un échéancier daté : ceux dont le billing-service doit
     * générer les échéances dues (appelé par le batch).
     *
     * @param tenantId identifiant du tenant courant
     * @return identifiants des contrats
     */
    public List<UUID> getBillableContractIds(String tenantId) {
        return repository.findByTenantIdAndDeletedFalse(tenantId).stream()
            .filter(c -> c.getStatus() == ContractStatus.ACTIVE && !c.getInstallments().isEmpty())
            .map(FinancialContract::getId)
            .toList();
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
        if (!entity.getInstallments().isEmpty() && request.amount().compareTo(entity.getAmount()) != 0) {
            throw new CtcException("Le contrat a un plan de facturation : modifiez le plan avant son montant",
                org.springframework.http.HttpStatus.CONFLICT);
        }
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
     * Remplace le plan de facturation (client, TVA, échéances datées). Règles : contrat en DRAFT seulement (le plan sert de
     * référence stable aux factures), somme des échéances = montant du contrat, échéances classées par date.
     *
     * @param id       identifiant du contrat
     * @param request  plan
     * @param tenantId identifiant du tenant courant
     * @return le contrat mis à jour
     */
    @Transactional
    public FinancialContractResponse setBillingPlan(UUID id, BillingPlanRequest request, String tenantId) {
        FinancialContract entity = findOrThrow(id, tenantId);
        if (entity.getStatus() != ContractStatus.DRAFT) {
            throw new CtcException("Le plan de facturation n'est modifiable que sur un contrat en brouillon", org.springframework.http.HttpStatus.CONFLICT);
        }
        java.math.BigDecimal sum = request.installments().stream().map(BillingPlanRequest.Installment::amount)
            .reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
        if (sum.compareTo(entity.getAmount()) != 0) {
            throw new CtcException("La somme des échéances (" + sum + ") doit égaler le montant du contrat (" + entity.getAmount() + ")",
                org.springframework.http.HttpStatus.CONFLICT);
        }
        entity.setBillingCustomerName(request.customerName().trim());
        entity.setBillingCustomerVat(request.customerVat() == null || request.customerVat().isBlank() ? null : request.customerVat().trim());
        entity.setBillingCustomerAddress(request.customerAddress() == null || request.customerAddress().isBlank() ? null : request.customerAddress().trim());
        entity.setBillingVatRate(request.vatRate());
        entity.getInstallments().clear();
        int position = 1;
        for (BillingPlanRequest.Installment i : request.installments().stream()
            .sorted(java.util.Comparator.comparing(BillingPlanRequest.Installment::dueDate)).toList()) {
            ContractInstallment ci = new ContractInstallment();
            ci.setPosition(position++);
            ci.setLabel(i.label() == null || i.label().isBlank() ? null : i.label().trim());
            ci.setDueDate(i.dueDate());
            ci.setAmount(i.amount());
            entity.getInstallments().add(ci);
        }
        log.info("Plan de facturation du contrat {} : {} échéance(s) (tenant: {})", id, entity.getInstallments().size(), tenantId);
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
