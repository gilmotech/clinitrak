package be.clinitrak.pharmacy.service;

import be.clinitrak.pharmacy.domain.entity.DrugStock;
import be.clinitrak.pharmacy.domain.entity.EmergencyUnblinding;
import be.clinitrak.pharmacy.domain.entity.InvestigationalDrug;
import be.clinitrak.pharmacy.domain.enums.StockStatus;
import be.clinitrak.pharmacy.domain.repository.DrugStockRepository;
import be.clinitrak.pharmacy.domain.repository.EmergencyUnblindingRepository;
import be.clinitrak.pharmacy.domain.repository.InvestigationalDrugRepository;
import be.clinitrak.pharmacy.dto.StockReceiveRequest;
import be.clinitrak.pharmacy.exception.PharmacyException;
import be.clinitrak.pharmacy.exception.PharmacyNotFoundException;
import be.clinitrak.pharmacy.mapper.PharmacyMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

/** Règles de stock (isolation tenant, statuts) et de levée d'insu (approbation unique). */
@ExtendWith(MockitoExtension.class)
@DisplayName("Pharmacy — stock et levée d'insu")
class PharmacyLifecycleRulesTest {

    private static final String TENANT = "t1";
    private static final UUID DRUG = UUID.randomUUID();

    @Mock DrugStockRepository stockRepo;
    @Mock InvestigationalDrugRepository drugRepo;
    @Mock EmergencyUnblindingRepository unblindingRepo;
    @Mock EncryptionService encryption;
    @Mock PharmacyMapper mapper;

    private static void assertStatus(Runnable r, HttpStatus status) {
        assertThatThrownBy(r::run).isInstanceOf(PharmacyException.class)
            .extracting(e -> ((PharmacyException) e).getStatus()).isEqualTo(status);
    }

    private InvestigationalDrug drug(String tenant) {
        InvestigationalDrug d = new InvestigationalDrug();
        d.setTenantId(tenant);
        d.setStudyId("S1");
        d.setDrugName("D");
        return d;
    }

    @Test
    @DisplayName("Réception : le médicament d'un autre tenant est introuvable")
    void receiveCrossTenant() {
        when(drugRepo.findById(DRUG)).thenReturn(Optional.of(drug("autre")));
        DrugStockService service = new DrugStockService(stockRepo, drugRepo, mapper);
        assertThatThrownBy(() -> service.receiveStock(new StockReceiveRequest(DRUG, "S1", 5, "u",
            LocalDate.now(), LocalDate.now().plusYears(1), "L1", null), TENANT))
            .isInstanceOf(PharmacyNotFoundException.class);
        verify(stockRepo, never()).save(any());
    }

    @Test
    @DisplayName("Réception : péremption avant réception et mauvaise étude refusées")
    void receiveValidation() {
        when(drugRepo.findById(DRUG)).thenReturn(Optional.of(drug(TENANT)));
        DrugStockService service = new DrugStockService(stockRepo, drugRepo, mapper);
        assertStatus(() -> service.receiveStock(new StockReceiveRequest(DRUG, "S1", 5, "u",
            LocalDate.now(), LocalDate.now().minusDays(1), "L1", null), TENANT), HttpStatus.BAD_REQUEST);
        assertStatus(() -> service.receiveStock(new StockReceiveRequest(DRUG, "AUTRE", 5, "u",
            LocalDate.now(), LocalDate.now().plusDays(30), "L1", null), TENANT), HttpStatus.BAD_REQUEST);
    }

    @Test
    @DisplayName("Statut de lot : états finaux définitifs, DISPENSED non manuel, lot périmé non disponible")
    void stockStatusRules() {
        UUID id = UUID.randomUUID();
        DrugStockService service = new DrugStockService(stockRepo, drugRepo, mapper);
        DrugStock stock = new DrugStock();
        stock.setTenantId(TENANT);
        stock.setStatus(StockStatus.QUARANTINE);
        stock.setExpiryDate(LocalDate.now().minusDays(1));
        when(stockRepo.findById(id)).thenReturn(Optional.of(stock));

        assertStatus(() -> service.updateStatus(id, StockStatus.AVAILABLE, TENANT), HttpStatus.CONFLICT); // périmé
        assertStatus(() -> service.updateStatus(id, StockStatus.DISPENSED, TENANT), HttpStatus.BAD_REQUEST);

        stock.setStatus(StockStatus.DESTROYED);
        assertStatus(() -> service.updateStatus(id, StockStatus.QUARANTINE, TENANT), HttpStatus.CONFLICT);
    }

    @Test
    @DisplayName("Levée d'insu : une approbation ne se rejoue ni ne se réécrit")
    void unblindingApprovedOnce() {
        UUID id = UUID.randomUUID();
        EmergencyUnblinding u = new EmergencyUnblinding();
        u.setTenantId(TENANT);
        u.setStudyId("S1");
        u.setApprovedBy("alice");
        u.setApprovedAt(LocalDateTime.now());
        when(unblindingRepo.findById(id)).thenReturn(Optional.of(u));
        EmergencyUnblindingService service = new EmergencyUnblindingService(unblindingRepo, drugRepo, encryption, mapper);

        assertStatus(() -> service.approve(id, "bob", TENANT), HttpStatus.CONFLICT);
        assertThat(u.getApprovedBy()).isEqualTo("alice");
        verify(unblindingRepo, never()).save(any());
    }
}
