package be.clinitrak.billing.service;

import be.clinitrak.billing.domain.*;
import be.clinitrak.billing.dto.InvoiceActionRequest;
import be.clinitrak.billing.dto.InvoiceLineRequest;
import be.clinitrak.billing.dto.InvoiceRequest;
import be.clinitrak.billing.dto.InvoiceResponse;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.billing.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@DisplayName("Billing — cycle de vie des factures")
class InvoiceServiceTest {

    InvoiceRepository repo = mock(InvoiceRepository.class);
    InvoiceSequenceRepository seqRepo = mock(InvoiceSequenceRepository.class);
    Clock clock = Clock.fixed(Instant.parse("2026-12-24T10:00:00Z"), ZoneOffset.UTC);
    InvoiceService service;
    be.clinitrak.billing.client.ContractClient contractClient = mock(be.clinitrak.billing.client.ContractClient.class);
    InvoiceSequence seq;

    @BeforeEach
    void setUp() {
        service = new InvoiceService(repo, seqRepo, clock, contractClient);
        TenantContext.set("t1");
        when(repo.save(any())).thenAnswer(i -> {
            Invoice inv = i.getArgument(0);
            if (inv.getId() == null) {
                inv.setId(UUID.randomUUID());
            }
            when(repo.findActive(inv.getId(), "t1")).thenReturn(Optional.of(inv));
            return inv;
        });
        when(seqRepo.lockFor(eq("t1"), anyInt())).thenAnswer(i -> Optional.ofNullable(seq));
        when(seqRepo.saveAndFlush(any())).thenAnswer(i -> {
            seq = i.getArgument(0);
            return seq;
        });
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private InvoiceRequest request(String qty, String price, String vat) {
        return new InvoiceRequest("CHU Test", null, null, "S1", null, null, LocalDate.parse("2027-01-31"), null,
            List.of(new InvoiceLineRequest("Frais de dossier", new BigDecimal(qty), new BigDecimal(price), new BigDecimal(vat))));
    }

    @Test
    @DisplayName("Les montants sont recalculés côté serveur, TVA arrondie par ligne")
    void totals() {
        InvoiceResponse r = service.create(new InvoiceRequest("CHU", null, null, null, null, null, null, null, List.of(
            new InvoiceLineRequest("A", new BigDecimal("3"), new BigDecimal("33.33"), new BigDecimal("21")),
            new InvoiceLineRequest("B", new BigDecimal("1.5"), new BigDecimal("10.01"), new BigDecimal("0")))), "u");
        // A : 99.99 HT, TVA 21.00 (20.9979) ; B : 15.02 HT (15.015), TVA 0
        assertThat(r.totalExclVat()).isEqualByComparingTo("115.01");
        assertThat(r.totalVat()).isEqualByComparingTo("21.00");
        assertThat(r.totalInclVat()).isEqualByComparingTo("136.01");
        assertThat(r.status()).isEqualTo(InvoiceStatus.DRAFT);
        assertThat(r.invoiceNumber()).isNull();
    }

    @Test
    @DisplayName("Émission : numéros continus AAAA-NNNNN, facture figée ensuite")
    void issueNumbersAndFreezes() {
        UUID a = service.create(request("1", "100", "21"), "u").id();
        UUID b = service.create(request("1", "50", "21"), "u").id();
        assertThat(service.issue(a, null).invoiceNumber()).isEqualTo("2026-00001");
        assertThat(service.issue(b, null).invoiceNumber()).isEqualTo("2026-00002");
        assertThatThrownBy(() -> service.update(a, request("1", "1", "21"))).isInstanceOf(BillingException.class)
            .satisfies(e -> assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT));
        assertThatThrownBy(() -> service.issue(a, null)).isInstanceOf(BillingException.class);
        assertThatThrownBy(() -> service.deleteDraft(a)).isInstanceOf(BillingException.class);
    }

    @Test
    @DisplayName("Paiement : seulement une facture émise, date cohérente ; payée = finale")
    void payment() {
        UUID id = service.create(request("1", "100", "21"), "u").id();
        assertThatThrownBy(() -> service.markPaid(id, null)).isInstanceOf(BillingException.class);
        service.issue(id, null);
        assertThatThrownBy(() -> service.markPaid(id, new InvoiceActionRequest(LocalDate.parse("2027-01-01"), null)))
            .isInstanceOf(BillingException.class);
        assertThat(service.markPaid(id, null).status()).isEqualTo(InvoiceStatus.PAID);
        assertThatThrownBy(() -> service.cancel(id, new InvoiceActionRequest(null, "erreur"))).isInstanceOf(BillingException.class);
    }

    @Test
    @DisplayName("Annulation : motif obligatoire ; un brouillon annulé reste sans numéro")
    void cancel() {
        UUID id = service.create(request("1", "100", "21"), "u").id();
        assertThatThrownBy(() -> service.cancel(id, new InvoiceActionRequest(null, " "))).isInstanceOf(BillingException.class);
        InvoiceResponse r = service.cancel(id, new InvoiceActionRequest(null, "doublon"));
        assertThat(r.status()).isEqualTo(InvoiceStatus.CANCELLED);
        assertThat(r.invoiceNumber()).isNull();
    }

    @Test
    @DisplayName("Une facture à zéro ou une échéance antérieure à l'émission ne s'émettent pas")
    void issueGuards() {
        UUID zero = service.create(request("1", "0", "21"), "u").id();
        assertThatThrownBy(() -> service.issue(zero, null)).isInstanceOf(BillingException.class);
        UUID id = service.create(request("1", "10", "21"), "u").id();
        assertThatThrownBy(() -> service.issue(id, new InvoiceActionRequest(LocalDate.parse("2026-12-25"), null)))
            .isInstanceOf(BillingException.class);   // futur
    }

    @Test
    @DisplayName("Sans tenant résolu, toute opération est refusée (403) ; facture d'un autre tenant = 404")
    void tenantIsolation() {
        UUID other = UUID.randomUUID();
        when(repo.findActive(other, "t1")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get(other)).satisfies(e -> assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
        TenantContext.clear();
        assertThatThrownBy(() -> service.create(request("1", "1", "21"), "u")).satisfies(e ->
            assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    private be.clinitrak.billing.client.ContractClient.Contract contract(String status, String amount) {
        return new be.clinitrak.billing.client.ContractClient.Contract(UUID.randomUUID(), "ST-2026-00001", new BigDecimal(amount), "EUR", status, "QUARTERLY");
    }

    private be.clinitrak.billing.dto.InvoiceFromContractRequest fromContract(UUID id, int n) {
        return new be.clinitrak.billing.dto.InvoiceFromContractRequest(id, n, "Promoteur SA", null, null, new BigDecimal("21"), null);
    }

    @Test
    @DisplayName("Depuis un contrat : total ÷ N, la dernière échéance solde l'arrondi, jamais au-delà du total")
    void fromContractInstallments() {
        var c = contract("ACTIVE", "1000.00");
        when(contractClient.get(c.id())).thenReturn(c);
        String cid = c.id().toString();
        // 1re échéance sur 3 : 333.33
        when(repo.countForContract("t1", cid)).thenReturn(0L);
        when(repo.sumExclForContract("t1", cid)).thenReturn(BigDecimal.ZERO);
        InvoiceResponse first = service.createFromContract(fromContract(c.id(), 3), "u");
        assertThat(first.totalExclVat()).isEqualByComparingTo("333.33");
        assertThat(first.contractId()).isEqualTo(cid);
        assertThat(first.studyId()).isEqualTo("ST-2026-00001");
        assertThat(first.totalVat()).isEqualByComparingTo("70.00");
        // 3e et dernière : solde 1000 - 666.66 = 333.34
        when(repo.countForContract("t1", cid)).thenReturn(2L);
        when(repo.sumExclForContract("t1", cid)).thenReturn(new BigDecimal("666.66"));
        assertThat(service.createFromContract(fromContract(c.id(), 3), "u").totalExclVat()).isEqualByComparingTo("333.34");
        // toutes générées
        when(repo.countForContract("t1", cid)).thenReturn(3L);
        assertThatThrownBy(() -> service.createFromContract(fromContract(c.id(), 3), "u")).isInstanceOf(BillingException.class);
    }

    @Test
    @DisplayName("Depuis un contrat : refusé si le contrat n'est pas actif ou sans montant")
    void fromContractGuards() {
        var draft = contract("DRAFT", "500");
        when(contractClient.get(draft.id())).thenReturn(draft);
        assertThatThrownBy(() -> service.createFromContract(fromContract(draft.id(), 1), "u"))
            .satisfies(e -> assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT));
        var zero = contract("ACTIVE", "0");
        when(contractClient.get(zero.id())).thenReturn(zero);
        assertThatThrownBy(() -> service.createFromContract(fromContract(zero.id(), 1), "u")).isInstanceOf(BillingException.class);
    }
}
