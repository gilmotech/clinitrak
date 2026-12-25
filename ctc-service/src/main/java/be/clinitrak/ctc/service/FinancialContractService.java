package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.entity.ContractInstallment;
import be.clinitrak.ctc.domain.entity.FinancialContract;
import be.clinitrak.ctc.client.BillingClient;
import be.clinitrak.ctc.dto.BillingPlanRequest;
import be.clinitrak.ctc.dto.PlanAmendmentRequest;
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
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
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
    private final BillingClient billing;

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
     * Avenant au plan d'un contrat <b>actif</b>. Les échéances déjà facturées (selon billing-service) sont figées : elles doivent
     * rester présentes avec le même rang, la même date et le même montant, car les factures y renvoient par leur rang. Les autres
     * échéances sont remplacées ; les nouvelles reçoivent des rangs au-delà du plus grand rang existant. Le montant du contrat peut
     * changer ; la somme du plan doit l'égaler. Les factures déjà créées ne sont pas modifiées (client et TVA ne valent que pour
     * les échéances futures).
     *
     * @param id       contrat
     * @param request  plan complet et motif
     * @param tenantId tenant courant
     * @return le contrat mis à jour
     * @throws CtcException 409 si le contrat n'est pas actif, n'a pas de plan, ou si une échéance facturée est modifiée ou retirée ; 503 si billing-service ne répond pas
     */
    @Transactional
    public FinancialContractResponse amendBillingPlan(UUID id, PlanAmendmentRequest request, String tenantId) {
        FinancialContract entity = findOrThrow(id, tenantId);
        if (entity.getStatus() != ContractStatus.ACTIVE) {
            throw new CtcException("L'avenant ne concerne que les contrats actifs (un brouillon se modifie directement)",
                HttpStatus.CONFLICT);
        }
        if (entity.getInstallments().isEmpty()) {
            throw new CtcException("Ce contrat n'a pas de plan de facturation", HttpStatus.CONFLICT);
        }
        Set<Integer> invoiced = billing.invoicedInstallments(id);
        Map<Integer, ContractInstallment> current = new HashMap<>();
        entity.getInstallments().forEach(i -> current.put(i.getPosition(), i));
        Set<Integer> seen = new HashSet<>();
        for (PlanAmendmentRequest.Installment i : request.installments()) {
            if (i.position() != null) {
                if (!current.containsKey(i.position())) {
                    throw new CtcException("Échéance " + i.position() + " inconnue", HttpStatus.CONFLICT);
                }
                if (!seen.add(i.position())) {
                    throw new CtcException("Échéance " + i.position() + " en double", HttpStatus.CONFLICT);
                }
            }
        }
        for (Integer position : invoiced) {
            ContractInstallment old = current.get(position);
            PlanAmendmentRequest.Installment sent = request.installments().stream()
                .filter(i -> position.equals(i.position())).findFirst().orElse(null);
            if (old != null && (sent == null || !old.getDueDate().equals(sent.dueDate()) || old.getAmount().compareTo(sent.amount()) != 0)) {
                throw new CtcException("L'échéance " + position + " est déjà facturée : sa date et son montant ne peuvent plus changer"
                    + " (annulez d'abord sa facture, ou créez une note de crédit et ajoutez une échéance)", HttpStatus.CONFLICT);
            }
        }
        BigDecimal newAmount = request.contractAmount() != null ? request.contractAmount() : entity.getAmount();
        BigDecimal sum = request.installments().stream().map(PlanAmendmentRequest.Installment::amount)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
        if (sum.compareTo(newAmount) != 0) {
            throw new CtcException("La somme des échéances (" + sum + ") doit égaler le montant du contrat (" + newAmount + ")",
                HttpStatus.CONFLICT);
        }
        int next = current.keySet().stream().mapToInt(Integer::intValue).max().orElse(0) + 1;
        List<ContractInstallment> rebuilt = new ArrayList<>();
        for (PlanAmendmentRequest.Installment i : request.installments().stream()
            .sorted(Comparator.comparing(PlanAmendmentRequest.Installment::dueDate)).toList()) {
            ContractInstallment ci = new ContractInstallment();
            ci.setPosition(i.position() != null ? i.position() : next++);
            ci.setLabel(i.label() == null || i.label().isBlank() ? null : i.label().trim());
            ci.setDueDate(i.dueDate());
            ci.setAmount(i.amount());
            rebuilt.add(ci);
        }
        rebuilt.sort(Comparator.comparingInt(ContractInstallment::getPosition));
        entity.setAmount(newAmount);
        entity.setBillingCustomerName(request.customerName().trim());
        entity.setBillingCustomerVat(request.customerVat() == null || request.customerVat().isBlank() ? null : request.customerVat().trim());
        entity.setBillingCustomerAddress(request.customerAddress() == null || request.customerAddress().isBlank() ? null : request.customerAddress().trim());
        entity.setBillingVatRate(request.vatRate());
        entity.getInstallments().clear();
        entity.getInstallments().addAll(rebuilt);
        log.info("Avenant au plan du contrat {} : {} échéance(s) dont {} déjà facturée(s), montant {} (tenant: {}) ; motif : {}",
            id, rebuilt.size(), invoiced.size(), newAmount, tenantId, request.reason());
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
