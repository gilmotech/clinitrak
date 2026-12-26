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
    BillingSettingsRepository settingsRepo = mock(BillingSettingsRepository.class);
    Clock clock = Clock.fixed(Instant.parse("2026-12-24T10:00:00Z"), ZoneOffset.UTC);
    InvoiceService service;
    InvoicePdfService pdfService = org.mockito.Mockito.spy(new InvoicePdfService());
    be.clinitrak.fields.CustomValuesService customValues = mock(be.clinitrak.fields.CustomValuesService.class);
    be.clinitrak.billing.client.ContractClient contractClient = mock(be.clinitrak.billing.client.ContractClient.class);
    java.util.Map<String, InvoiceSequence> seqs = new java.util.HashMap<>();
    java.util.List<Invoice> saved = new java.util.ArrayList<>();

    @BeforeEach
    void setUp() {
        service = new InvoiceService(repo, seqRepo, clock, contractClient, settingsRepo, pdfService, customValues);
        TenantContext.set("t1");
        when(repo.save(any())).thenAnswer(i -> {
            Invoice inv = i.getArgument(0);
            if (inv.getId() == null) {
                inv.setId(UUID.randomUUID());
            }
            when(repo.findActive(inv.getId(), "t1")).thenReturn(Optional.of(inv));
            if (!saved.contains(inv)) {
                saved.add(inv);
            }
            return inv;
        });
        when(seqRepo.lockFor(eq("t1"), anyInt(), anyString())).thenAnswer(i -> Optional.ofNullable(seqs.get((String) i.getArgument(2))));
        when(seqRepo.saveAndFlush(any())).thenAnswer(i -> {
            InvoiceSequence s = i.getArgument(0);
            seqs.put(s.getDocType(), s);
            return s;
        });
        when(repo.findCreditNotes(eq("t1"), any())).thenAnswer(i -> saved.stream()
            .filter(n -> i.getArgument(1).equals(n.getCreditedInvoiceId())).toList());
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
        return new be.clinitrak.billing.client.ContractClient.Contract(UUID.randomUUID(), "ST-2026-00001", new BigDecimal(amount), "EUR", status, "QUARTERLY",
            null, null, null, null, null);
    }

    private be.clinitrak.billing.client.ContractClient.Contract planned(String status) {
        var i = (java.util.function.BiFunction<Integer, String, be.clinitrak.billing.client.ContractClient.Installment>)
            (pos, date) -> new be.clinitrak.billing.client.ContractClient.Installment(pos, null, LocalDate.parse(date), new BigDecimal("500.00"));
        return new be.clinitrak.billing.client.ContractClient.Contract(UUID.randomUUID(), "ST-2026-00001", new BigDecimal("1500.00"), "EUR",
            status, null, "Promoteur SA", "BE0987654321", "Rue 2", new BigDecimal("21"),
            List.of(i.apply(1, "2026-06-01"), i.apply(2, "2026-12-01"), i.apply(3, "2027-06-01")));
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

    private UUID issued(String price) {
        UUID id = service.create(request("1", price, "21"), "u").id();
        service.issue(id, null);
        return id;
    }

    private be.clinitrak.billing.dto.CreditNoteRequest credit(String reason, String... prices) {
        return new be.clinitrak.billing.dto.CreditNoteRequest(reason, java.util.Arrays.stream(prices)
            .map(p -> new InvoiceLineRequest("Remise", BigDecimal.ONE, new BigDecimal(p), new BigDecimal("21"))).toList());
    }

    @Test
    @DisplayName("Note de crédit totale : copie les lignes, série NC- distincte, montants positifs liés à la facture")
    void fullCreditNote() {
        UUID id = issued("100");
        InvoiceResponse n = service.createCreditNote(id, credit("Erreur de facturation"), "u");
        assertThat(n.docType()).isEqualTo(DocumentType.CREDIT_NOTE);
        assertThat(n.creditedInvoiceId()).isEqualTo(id);
        assertThat(n.totalExclVat()).isEqualByComparingTo("100.00");
        assertThat(n.totalInclVat()).isEqualByComparingTo("121.00");
        assertThat(n.contractId()).isNull();
        assertThat(n.notes()).isEqualTo("Erreur de facturation");
        assertThat(service.issue(n.id(), null).invoiceNumber()).isEqualTo("NC-2026-00001");
        // la série des factures n'est pas consommée par les notes
        assertThat(service.issue(service.create(request("1", "10", "21"), "u").id(), null).invoiceNumber()).isEqualTo("2026-00002");
    }

    @Test
    @DisplayName("Notes de crédit partielles : le cumul ne dépasse jamais la facture ; une note annulée libère son montant")
    void partialCap() {
        UUID id = issued("100");   // 100 HT / 121 TTC
        service.createCreditNote(id, credit("Remise", "60"), "u");
        assertThatThrownBy(() -> service.createCreditNote(id, credit("Trop", "50"), "u"))
            .satisfies(e -> assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT));
        // crédit total refusé dès qu'une note active existe
        assertThatThrownBy(() -> service.createCreditNote(id, credit("Tout"), "u")).isInstanceOf(BillingException.class);
        // 40 passe (cumul 100 = facture)
        InvoiceResponse second = service.createCreditNote(id, credit("Solde", "40"), "u");
        assertThat(second.totalExclVat()).isEqualByComparingTo("40.00");
        // annuler le brouillon libère le montant
        service.cancel(second.id(), new InvoiceActionRequest(null, "erreur"));
        assertThat(service.createCreditNote(id, credit("Reprise", "40"), "u").status()).isEqualTo(InvoiceStatus.DRAFT);
    }

    @Test
    @DisplayName("Une note de crédit exige une facture émise ou payée, ne se crédite pas, ne se paie pas et ne se modifie pas")
    void creditNoteGuards() {
        UUID draft = service.create(request("1", "100", "21"), "u").id();
        assertThatThrownBy(() -> service.createCreditNote(draft, credit("x", "10"), "u")).isInstanceOf(BillingException.class);
        UUID id = issued("100");
        service.markPaid(id, null);
        UUID note = service.createCreditNote(id, credit("Remise", "10"), "u").id();   // payée : autorisé
        assertThatThrownBy(() -> service.createCreditNote(note, credit("x", "1"), "u")).isInstanceOf(BillingException.class);
        assertThatThrownBy(() -> service.update(note, request("1", "1", "21"))).isInstanceOf(BillingException.class);
        service.issue(note, null);
        assertThatThrownBy(() -> service.markPaid(note, null)).isInstanceOf(BillingException.class);
        assertThatThrownBy(() -> service.cancel(note, new InvoiceActionRequest(null, "x"))).isInstanceOf(BillingException.class);
    }

    @Test
    @DisplayName("PDF : refusé pour un brouillon et sans coordonnées du vendeur, produit pour un document émis")
    void pdfRules() {
        UUID draft = service.create(request("1", "100", "21"), "u").id();
        assertThatThrownBy(() -> service.pdf(draft)).satisfies(e ->
            assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT));
        UUID id = issued("100");
        assertThatThrownBy(() -> service.pdf(id)).hasMessageContaining("coordonnées du vendeur");
        BillingSettings st = new BillingSettings();
        st.setTenantId("t1");
        st.setSellerName("CHU");
        st.setSellerAddress("Rue 1");
        st.setSellerVat("BE0123456789");
        when(settingsRepo.findForTenant("t1")).thenReturn(Optional.of(st));
        InvoiceService.PdfDocument doc = service.pdf(id);
        assertThat(doc.filename()).isEqualTo("facture-2026-00001.pdf");
        assertThat(new String(doc.content(), 0, 4, java.nio.charset.StandardCharsets.US_ASCII)).isEqualTo("%PDF");
        UUID note = service.createCreditNote(id, credit("Remise", "10"), "u").id();
        service.issue(note, null);
        assertThat(service.pdf(note).filename()).isEqualTo("note-de-credit-NC-2026-00001.pdf");
    }

    @Test
    @DisplayName("PDF : les champs imprimables de la facture courante sont lus à chaque génération et transmis au rendu")
    void pdfCarriesPrintableFields() {
        UUID id = issued("100");
        BillingSettings st = new BillingSettings();
        st.setTenantId("t1");
        st.setSellerName("CHU");
        st.setSellerAddress("Rue 1");
        st.setSellerVat("BE0123456789");
        when(settingsRepo.findForTenant("t1")).thenReturn(Optional.of(st));
        var fields = List.of(new be.clinitrak.fields.PrintableField("N° de commande", "PO-1"));
        when(customValues.printableFields("INVOICE", id)).thenReturn(fields);
        service.pdf(id);
        service.pdf(id);
        org.mockito.Mockito.verify(customValues, org.mockito.Mockito.times(2)).printableFields("INVOICE", id);
        org.mockito.Mockito.verify(pdfService, org.mockito.Mockito.times(2)).render(any(), any(), any(), eq(fields));
    }

    @Test
    @DisplayName("Échéancier : seules les échéances dues et non facturées donnent un brouillon, avec client, TVA et montant du plan")
    void dueFromPlan() {
        var c = planned("ACTIVE");
        when(contractClient.get(c.id())).thenReturn(c);
        String cid = c.id().toString();
        when(repo.findInvoicedInstallments("t1", cid)).thenReturn(List.of(1));   // la 1re est déjà facturée
        List<InvoiceResponse> created = service.createDueFromPlan(c.id(), null, "u");   // aujourd'hui = 2026-12-24 : 1 et 2 dues
        assertThat(created).hasSize(1);
        InvoiceResponse r = created.get(0);
        assertThat(r.totalExclVat()).isEqualByComparingTo("500.00");
        assertThat(r.totalVat()).isEqualByComparingTo("105.00");
        assertThat(r.customerName()).isEqualTo("Promoteur SA");
        assertThat(r.contractId()).isEqualTo(cid);
        assertThat(saved.get(saved.size() - 1).getContractInstallment()).isEqualTo(2);
        // rien de plus à générer à cette date ; avec upTo plus tardif la 3e apparaît
        when(repo.findInvoicedInstallments("t1", cid)).thenReturn(List.of(1, 2));
        assertThat(service.createDueFromPlan(c.id(), null, "u")).isEmpty();
        assertThat(service.createDueFromPlan(c.id(), LocalDate.parse("2027-06-01"), "u")).hasSize(1);
    }

    @Test
    @DisplayName("Échéancier : contrat inactif, sans plan ou plan sans client → 409 ; le découpage par nombre est refusé si un plan existe")
    void planGuards() {
        var inactive = planned("DRAFT");
        when(contractClient.get(inactive.id())).thenReturn(inactive);
        assertThatThrownBy(() -> service.createDueFromPlan(inactive.id(), null, "u")).isInstanceOf(BillingException.class);
        var noPlan = contract("ACTIVE", "1000");
        when(contractClient.get(noPlan.id())).thenReturn(noPlan);
        assertThatThrownBy(() -> service.createDueFromPlan(noPlan.id(), null, "u"))
            .satisfies(e -> assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT));
        var plan = planned("ACTIVE");
        when(contractClient.get(plan.id())).thenReturn(plan);
        assertThatThrownBy(() -> service.createFromContract(fromContract(plan.id(), 3), "u"))
            .satisfies(e -> assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT));
    }

    // ── appelants restreints (pharmacie, éthique) ────────────────────────────

    private void as(String user, String... roles) {
        var authorities = java.util.Arrays.stream(roles).map(org.springframework.security.core.authority.SimpleGrantedAuthority::new).toList();
        org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(
            new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(user, null, authorities));
    }

    @AfterEach
    void clearSecurity() {
        org.springframework.security.core.context.SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("Pharmacie : le brouillon est créé avec l'origine PHARMACY, jamais pour un contrat")
    void restrictedCreate() {
        as("pharma@h.be", "ROLE_PHARMACIST");
        InvoiceResponse r = service.create(request("1", "100", "21"), "pharma@h.be");
        assertThat(r.origin()).isEqualTo(InvoiceOrigin.PHARMACY);
        InvoiceRequest withContract = new InvoiceRequest("CHU", null, null, "S1", UUID.randomUUID().toString(), null, null, null,
            List.of(new InvoiceLineRequest("x", BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO)));
        assertThatThrownBy(() -> service.create(withContract, "pharma@h.be")).satisfies(e ->
            assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
        as("ce@h.be", "ROLE_CE_SECRETARY");
        assertThat(service.create(request("1", "10", "21"), "ce@h.be").origin()).isEqualTo(InvoiceOrigin.ETHICS);
    }

    @Test
    @DisplayName("Pharmacie/éthique : seulement ses propres brouillons (404 sinon) ; ni émission, ni paiement, ni annulation, ni PDF")
    void restrictedVisibility() {
        as("pharma@h.be", "ROLE_PHARMACIST");
        UUID mine = service.create(request("1", "100", "21"), "pharma@h.be").id();
        assertThat(service.get(mine).id()).isEqualTo(mine);
        assertThat(service.update(mine, request("2", "50", "21")).totalExclVat()).isEqualByComparingTo("100.00");
        as("autre@h.be", "ROLE_PHARMACIST");
        assertThatThrownBy(() -> service.get(mine)).satisfies(e -> assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
        assertThatThrownBy(() -> service.update(mine, request("1", "1", "21"))).isInstanceOf(BillingException.class);
        assertThatThrownBy(() -> service.deleteDraft(mine)).isInstanceOf(BillingException.class);
        as("ce@h.be", "ROLE_CE_COORDINATOR");
        assertThatThrownBy(() -> service.get(mine)).isInstanceOf(BillingException.class);   // autre origine
        as("pharma@h.be", "ROLE_PHARMACIST");
        for (Runnable forbidden : List.<Runnable>of(() -> service.issue(mine, null), () -> service.markPaid(mine, null),
            () -> service.cancel(mine, new InvoiceActionRequest(null, "x")), () -> service.pdf(mine), service::overdueCount,
            () -> service.createCreditNote(mine, credit("x", "1"), "u"))) {
            assertThatThrownBy(forbidden::run).satisfies(e -> assertThat(((BillingException) e).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
        }
        service.deleteDraft(mine);   // son propre brouillon : autorisé
    }

    @Test
    @DisplayName("La comptabilité voit et émet tous les brouillons, quelle que soit leur origine")
    void financialSeesAll() {
        as("pharma@h.be", "ROLE_PHARMACIST");
        UUID draft = service.create(request("1", "100", "21"), "pharma@h.be").id();
        as("cofi@h.be", "ROLE_CTC_COFI");
        assertThat(service.get(draft).origin()).isEqualTo(InvoiceOrigin.PHARMACY);
        assertThat(service.issue(draft, null).invoiceNumber()).isEqualTo("2026-00001");
    }

    @Test
    @DisplayName("Une facture générée depuis un contrat a l'origine CONTRACT")
    void contractOrigin() {
        var c = contract("ACTIVE", "1000.00");
        when(contractClient.get(c.id())).thenReturn(c);
        when(repo.countForContract(any(), any())).thenReturn(0L);
        when(repo.sumExclForContract(any(), any())).thenReturn(BigDecimal.ZERO);
        assertThat(service.createFromContract(fromContract(c.id(), 2), "u").origin()).isEqualTo(InvoiceOrigin.CONTRACT);
    }
}
