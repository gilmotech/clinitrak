package be.clinitrak.ctc.service;

import be.clinitrak.ctc.domain.entity.FinancialContract;
import be.clinitrak.ctc.domain.entity.MonitoringVisit;
import be.clinitrak.ctc.domain.entity.QualityEvent;
import be.clinitrak.ctc.domain.entity.StatisticsRequest;
import be.clinitrak.ctc.domain.enums.*;
import be.clinitrak.ctc.domain.repository.FinancialContractRepository;
import be.clinitrak.ctc.domain.repository.MonitoringVisitRepository;
import be.clinitrak.ctc.domain.repository.QualityEventRepository;
import be.clinitrak.ctc.domain.repository.StatisticsRequestRepository;
import be.clinitrak.ctc.dto.*;
import be.clinitrak.ctc.exception.CtcException;
import be.clinitrak.ctc.exception.CtcNotFoundException;
import be.clinitrak.ctc.mapper.CtcMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Tests des mises à jour, changements de statut et suppressions des sous-modules CTC
 * (visites, contrats, événements qualité, demandes statistiques).
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("Sous-modules CTC — cycle de vie")
class CtcLifecycleServicesTest {

    private static final String TENANT = "t1";
    private static final UUID ID = UUID.randomUUID();

    @Mock MonitoringVisitRepository visitRepo;
    @Mock FinancialContractRepository contractRepo;
    @Mock QualityEventRepository eventRepo;
    @Mock StatisticsRequestRepository statsRepo;
    @Mock CtcMapper mapper;

    @Test
    @DisplayName("Visite : modification des champs éditables, statut inchangé")
    void visitUpdate() {
        MonitoringVisit v = new MonitoringVisit();
        when(visitRepo.findByIdAndTenantIdAndDeletedFalse(ID, TENANT)).thenReturn(Optional.of(v));
        when(visitRepo.save(v)).thenReturn(v);

        new MonitoringVisitService(visitRepo, mapper).update(ID,
            new MonitoringVisitUpdateRequest(LocalDate.of(2026, 1, 5), VisitType.ROUTINE, "CRA X", "RAS", null, "rapport"),
            TENANT);

        assertThat(v.getMonitorName()).isEqualTo("CRA X");
        assertThat(v.getReport()).isEqualTo("rapport");
        assertThat(v.getStatus()).isEqualTo(VisitStatus.PLANNED);
    }

    @Test
    @DisplayName("Visite annulée : modification refusée (409)")
    void cancelledVisitNotEditable() {
        MonitoringVisit v = new MonitoringVisit();
        v.setStatus(VisitStatus.CANCELLED);
        when(visitRepo.findByIdAndTenantIdAndDeletedFalse(ID, TENANT)).thenReturn(Optional.of(v));

        assertThatThrownBy(() -> new MonitoringVisitService(visitRepo, mapper).update(ID,
            new MonitoringVisitUpdateRequest(LocalDate.now(), VisitType.ROUTINE, "X", null, null, null), TENANT))
            .isInstanceOf(CtcException.class)
            .extracting(e -> ((CtcException) e).getHttpStatus()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    @DisplayName("Visite : PLANNED → COMPLETED puis changement refusé")
    void visitStatusFinal() {
        MonitoringVisit v = new MonitoringVisit();
        when(visitRepo.findByIdAndTenantIdAndDeletedFalse(ID, TENANT)).thenReturn(Optional.of(v));
        when(visitRepo.save(v)).thenReturn(v);
        MonitoringVisitService service = new MonitoringVisitService(visitRepo, mapper);

        service.updateStatus(ID, new VisitStatusRequest(VisitStatus.COMPLETED), TENANT);
        assertThat(v.getStatus()).isEqualTo(VisitStatus.COMPLETED);

        assertThatThrownBy(() -> service.updateStatus(ID, new VisitStatusRequest(VisitStatus.PLANNED), TENANT))
            .isInstanceOf(CtcException.class);
        // statut identique : sans effet, sans erreur
        service.updateStatus(ID, new VisitStatusRequest(VisitStatus.COMPLETED), TENANT);
    }

    @Test
    @DisplayName("Contrat : terminé = non modifiable ; devise EUR par défaut à la modification")
    void contractRules() {
        FinancialContract c = new FinancialContract();
        when(contractRepo.findByIdAndTenantIdAndDeletedFalse(ID, TENANT)).thenReturn(Optional.of(c));
        when(contractRepo.save(c)).thenReturn(c);
        FinancialContractService service = new FinancialContractService(contractRepo, mapper, mock(be.clinitrak.ctc.client.BillingClient.class));

        service.update(ID, new FinancialContractUpdateRequest(ContractType.values()[0], LocalDate.now(),
            new BigDecimal("1200.50"), null, null, "30 jours"), TENANT);
        assertThat(c.getCurrency()).isEqualTo(Currency.EUR);
        assertThat(c.getAmount()).isEqualByComparingTo("1200.50");

        service.updateStatus(ID, new ContractStatusRequest(ContractStatus.ACTIVE), TENANT);
        service.updateStatus(ID, new ContractStatusRequest(ContractStatus.COMPLETED), TENANT);
        assertThatThrownBy(() -> service.update(ID, new FinancialContractUpdateRequest(ContractType.values()[0],
            LocalDate.now(), BigDecimal.TEN, null, null, null), TENANT)).isInstanceOf(CtcException.class);
    }

    @Test
    @DisplayName("Événement qualité : la clôture renseigne la date de clôture")
    void eventClosure() {
        QualityEvent e = new QualityEvent();
        when(eventRepo.findByIdAndTenantIdAndDeletedFalse(ID, TENANT)).thenReturn(Optional.of(e));
        when(eventRepo.save(e)).thenReturn(e);
        QualityEventService service = new QualityEventService(eventRepo, mapper);

        service.updateStatus(ID, new EventStatusRequest(EventStatus.IN_PROGRESS), TENANT);
        assertThat(e.getClosureDate()).isNull();
        service.updateStatus(ID, new EventStatusRequest(EventStatus.CLOSED), TENANT);
        assertThat(e.getClosureDate()).isEqualTo(LocalDate.now());
        assertThatThrownBy(() -> service.updateStatus(ID, new EventStatusRequest(EventStatus.OPEN), TENANT))
            .isInstanceOf(CtcException.class);
    }

    @Test
    @DisplayName("Demande statistique : la livraison renseigne la date de livraison")
    void statsDelivery() {
        StatisticsRequest r = new StatisticsRequest();
        when(statsRepo.findByIdAndTenantIdAndDeletedFalse(ID, TENANT)).thenReturn(Optional.of(r));
        when(statsRepo.save(r)).thenReturn(r);

        new StatisticsRequestService(statsRepo, mapper)
            .updateStatus(ID, new StatisticsStatusRequest(StatisticsStatus.DELIVERED), TENANT);

        assertThat(r.getDeliveredDate()).isEqualTo(LocalDate.now());
    }

    @Test
    @DisplayName("Suppression logique et objet introuvable dans le tenant (404)")
    void deleteAndNotFound() {
        QualityEvent e = new QualityEvent();
        when(eventRepo.findByIdAndTenantIdAndDeletedFalse(ID, TENANT)).thenReturn(Optional.of(e));
        QualityEventService service = new QualityEventService(eventRepo, mapper);
        service.delete(ID, TENANT);
        assertThat(e.isDeleted()).isTrue();
        verify(eventRepo).save(e);

        when(eventRepo.findByIdAndTenantIdAndDeletedFalse(ID, "autre")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.delete(ID, "autre")).isInstanceOf(CtcNotFoundException.class);
    }
}
