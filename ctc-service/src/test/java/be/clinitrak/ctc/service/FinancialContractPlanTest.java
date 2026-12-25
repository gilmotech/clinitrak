package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.entity.FinancialContract;
import be.clinitrak.ctc.domain.enums.ContractStatus;
import be.clinitrak.ctc.domain.repository.FinancialContractRepository;
import be.clinitrak.ctc.dto.BillingPlanRequest;
import be.clinitrak.ctc.exception.CtcException;
import be.clinitrak.ctc.mapper.CtcMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DisplayName("CTC — plan de facturation d'un contrat")
class FinancialContractPlanTest {

    FinancialContractRepository repo = mock(FinancialContractRepository.class);
    FinancialContractService service = new FinancialContractService(repo, mock(CtcMapper.class));
    UUID id = UUID.randomUUID();

    private FinancialContract contract(ContractStatus status) {
        FinancialContract c = new FinancialContract();
        c.setTenantId("t1");
        c.setAmount(new BigDecimal("1000.00"));
        c.setStatus(status);
        when(repo.findByIdAndTenantIdAndDeletedFalse(id, "t1")).thenReturn(Optional.of(c));
        when(repo.save(any())).thenAnswer(i -> i.getArgument(0));
        return c;
    }

    private BillingPlanRequest plan(String... amounts) {
        int[] month = {0};
        return new BillingPlanRequest(" Promoteur SA ", "", null, new BigDecimal("21"), java.util.Arrays.stream(amounts)
            .map(a -> new BillingPlanRequest.Installment(null, LocalDate.parse("2027-01-01").plusMonths(3L * (3 - month[0]++)),
                new BigDecimal(a))).toList());
    }

    @Test
    @DisplayName("Le plan est enregistré trié par date, positions 1..n, champs vides ramenés à null")
    void savesSorted() {
        FinancialContract c = contract(ContractStatus.DRAFT);
        service.setBillingPlan(id, plan("400.00", "300.00", "300.00"), "t1");
        assertThat(c.getInstallments()).hasSize(3);
        assertThat(c.getInstallments()).extracting(i -> i.getPosition()).containsExactly(1, 2, 3);
        assertThat(c.getInstallments().get(0).getDueDate()).isBefore(c.getInstallments().get(2).getDueDate());
        assertThat(c.getBillingCustomerName()).isEqualTo("Promoteur SA");
        assertThat(c.getBillingCustomerVat()).isNull();
    }

    @Test
    @DisplayName("La somme des échéances doit égaler le montant du contrat")
    void sumMustMatch() {
        contract(ContractStatus.DRAFT);
        assertThatThrownBy(() -> service.setBillingPlan(id, plan("500.00", "400.00"), "t1")).isInstanceOf(CtcException.class);
    }

    @Test
    @DisplayName("Le plan n'est plus modifiable une fois le contrat activé")
    void onlyDraft() {
        contract(ContractStatus.ACTIVE);
        assertThatThrownBy(() -> service.setBillingPlan(id, plan("500.00", "500.00"), "t1")).isInstanceOf(CtcException.class);
    }

    @Test
    @DisplayName("Le montant d'un contrat avec plan ne se modifie pas sans refaire le plan")
    void amountLockedByPlan() {
        FinancialContract c = contract(ContractStatus.DRAFT);
        service.setBillingPlan(id, plan("500.00", "500.00"), "t1");
        assertThatThrownBy(() -> service.update(id, new be.clinitrak.ctc.dto.FinancialContractUpdateRequest(
            be.clinitrak.ctc.domain.enums.ContractType.values()[0], LocalDate.now(), new BigDecimal("2000.00"), null, null, null), "t1"))
            .isInstanceOf(CtcException.class);
        assertThat(c.getAmount()).isEqualByComparingTo("1000.00");
    }

    @Test
    @DisplayName("Contrats facturables : actifs avec échéancier seulement")
    void billable() {
        FinancialContract withPlan = contract(ContractStatus.ACTIVE);
        withPlan.setId(UUID.randomUUID());
        withPlan.getInstallments().add(new be.clinitrak.ctc.domain.entity.ContractInstallment());
        FinancialContract noPlan = new FinancialContract();
        noPlan.setId(UUID.randomUUID());
        noPlan.setStatus(ContractStatus.ACTIVE);
        FinancialContract draft = new FinancialContract();
        draft.setId(UUID.randomUUID());
        draft.setStatus(ContractStatus.DRAFT);
        draft.getInstallments().add(new be.clinitrak.ctc.domain.entity.ContractInstallment());
        when(repo.findByTenantIdAndDeletedFalse("t1")).thenReturn(List.of(withPlan, noPlan, draft));
        assertThat(service.getBillableContractIds("t1")).containsExactly(withPlan.getId());
    }
}
