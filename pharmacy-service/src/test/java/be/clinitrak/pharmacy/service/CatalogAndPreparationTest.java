package be.clinitrak.pharmacy.service;

import be.clinitrak.pharmacy.domain.entity.CatalogItem;
import be.clinitrak.pharmacy.domain.entity.DrugComponent;
import be.clinitrak.pharmacy.domain.entity.InvestigationalDrug;
import be.clinitrak.pharmacy.domain.enums.*;
import be.clinitrak.pharmacy.domain.repository.CatalogItemRepository;
import be.clinitrak.pharmacy.domain.repository.DrugComponentRepository;
import be.clinitrak.pharmacy.domain.repository.InvestigationalDrugRepository;
import be.clinitrak.pharmacy.dto.*;
import be.clinitrak.pharmacy.exception.PharmacyException;
import be.clinitrak.pharmacy.exception.PharmacyNotFoundException;
import be.clinitrak.pharmacy.mapper.PharmacyMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Catalogue de médicaments, création d'un médicament depuis le catalogue, composition d'une préparation. */
@ExtendWith(MockitoExtension.class)
@DisplayName("Pharmacy — catalogue et préparations")
class CatalogAndPreparationTest {

    private static final String TENANT = "t1";

    @Mock CatalogItemRepository catalogRepo;
    @Mock DrugComponentRepository componentRepo;
    @Mock InvestigationalDrugRepository drugRepo;
    @Mock PharmacyMapper mapper;
    @Mock EncryptionService encryption;
    @Mock StudyReferenceService studyRefs;
    @Mock be.clinitrak.fields.CustomFields customFields;

    private static void assertStatus(Runnable r, HttpStatus status) {
        assertThatThrownBy(r::run).isInstanceOf(PharmacyException.class)
            .extracting(e -> ((PharmacyException) e).getStatus()).isEqualTo(status);
    }

    private CatalogItem nacl(String tenant, CatalogSource source) {
        CatalogItem c = new CatalogItem();
        c.setId(UUID.randomUUID());
        c.setTenantId(tenant);
        c.setName("Chlorure de sodium 0,9 %");
        c.setInn("sodium chloride");
        c.setDosage("0,9 %");
        c.setForm(DrugForm.SOLUTION);
        c.setKind(CatalogKind.DILUENT);
        c.setSource(source);
        return c;
    }

    private static CatalogItemRequest request(String name) {
        return new CatalogItemRequest(name, null, null, "0,9 %", DrugForm.SOLUTION, null, null, CatalogKind.DILUENT, null);
    }

    @Test
    @DisplayName("Recherche : filtre texte, entrées inactives masquées par défaut")
    void search() {
        CatalogItem a = nacl(null, CatalogSource.MANUAL);
        CatalogItem inactive = nacl(TENANT, CatalogSource.MANUAL);
        inactive.setName("Glucose 5 %");
        inactive.setActive(false);
        when(catalogRepo.findVisible(TENANT)).thenReturn(List.of(a, inactive));
        CatalogService service = new CatalogService(catalogRepo);

        assertThat(service.search(TENANT, "sodium", false)).hasSize(1);
        assertThat(service.search(TENANT, null, false)).hasSize(1);
        assertThat(service.search(TENANT, null, true)).hasSize(2);
    }

    @Test
    @DisplayName("Entrées partagées et officielles : lecture seule ; doublon refusé")
    void readOnlyAndDuplicates() {
        CatalogService service = new CatalogService(catalogRepo);
        CatalogItem shared = nacl(null, CatalogSource.MANUAL);
        CatalogItem official = nacl(TENANT, CatalogSource.OFFICIAL);
        when(catalogRepo.findVisibleById(shared.getId(), TENANT)).thenReturn(Optional.of(shared));
        when(catalogRepo.findVisibleById(official.getId(), TENANT)).thenReturn(Optional.of(official));
        assertStatus(() -> service.update(shared.getId(), request("X"), TENANT), HttpStatus.CONFLICT);
        assertStatus(() -> service.deactivate(official.getId(), TENANT), HttpStatus.CONFLICT);

        when(catalogRepo.findVisible(TENANT)).thenReturn(List.of(shared));
        assertStatus(() -> service.create(request("chlorure de sodium 0,9 %"), TENANT), HttpStatus.CONFLICT);
    }

    @Test
    @DisplayName("Entrée désactivée : inutilisable pour créer un médicament")
    void inactiveNotUsable() {
        CatalogItem c = nacl(TENANT, CatalogSource.MANUAL);
        c.setActive(false);
        when(catalogRepo.findVisibleById(c.getId(), TENANT)).thenReturn(Optional.of(c));
        assertStatus(() -> new CatalogService(catalogRepo).requireUsable(c.getId(), TENANT), HttpStatus.CONFLICT);
    }

    @Test
    @DisplayName("Création d'un médicament : champs repris du catalogue, la saisie prime")
    void createDrugFromCatalog() {
        CatalogItem c = nacl(null, CatalogSource.MANUAL);
        CatalogService catalogService = mock(CatalogService.class);
        when(catalogService.requireUsable(c.getId(), TENANT)).thenReturn(c);
        when(customFields.write(any(), any(), any())).thenReturn(java.util.Map.of());
        when(drugRepo.save(any(InvestigationalDrug.class))).thenAnswer(i -> i.getArgument(0));
        when(mapper.toResponse(any(InvestigationalDrug.class))).thenReturn(mock(DrugResponse.class));
        DrugService service = new DrugService(drugRepo, mapper, encryption, studyRefs, customFields, catalogService);

        service.create(new DrugCreateRequest("S1", null, null, "0,45 %", null, null, null, null, null,
            DrugCategory.NIMP, null, null, c.getId()), TENANT);

        ArgumentCaptor<InvestigationalDrug> captor = ArgumentCaptor.forClass(InvestigationalDrug.class);
        verify(drugRepo).save(captor.capture());
        InvestigationalDrug saved = captor.getValue();
        assertThat(saved.getDrugName()).isEqualTo("Chlorure de sodium 0,9 %");
        assertThat(saved.getInn()).isEqualTo("sodium chloride");
        assertThat(saved.getForm()).isEqualTo(DrugForm.SOLUTION);
        assertThat(saved.getDosage()).isEqualTo("0,45 %");
        assertThat(saved.getCatalogId()).isEqualTo(c.getId());
    }

    @Test
    @DisplayName("Création sans nom ni forme ni catalogue : 400")
    void createDrugWithoutNameOrForm() {
        DrugService service = new DrugService(drugRepo, mapper, encryption, studyRefs, customFields, mock(CatalogService.class));
        assertStatus(() -> service.create(new DrugCreateRequest("S1", null, null, null, null, null, null, null, null,
            DrugCategory.IMP, null, null, null), TENANT), HttpStatus.BAD_REQUEST);
    }

    private InvestigationalDrug drug(String study) {
        InvestigationalDrug d = new InvestigationalDrug();
        d.setId(UUID.randomUUID());
        d.setTenantId(TENANT);
        d.setStudyId(study);
        d.setDrugName("Préparation A");
        return d;
    }

    @Test
    @DisplayName("Préparation : NaCl du catalogue ajouté une seule fois ; exactement une source")
    void addComponent() {
        InvestigationalDrug prep = drug("S1");
        CatalogItem c = nacl(null, CatalogSource.MANUAL);
        CatalogService catalogService = mock(CatalogService.class);
        when(catalogService.requireUsable(c.getId(), TENANT)).thenReturn(c);
        when(drugRepo.findById(prep.getId())).thenReturn(Optional.of(prep));
        when(componentRepo.findByDrugIdAndTenantIdAndDeletedFalse(prep.getId(), TENANT)).thenReturn(List.of());
        when(componentRepo.save(any(DrugComponent.class))).thenAnswer(i -> i.getArgument(0));
        when(catalogRepo.findById(c.getId())).thenReturn(Optional.of(c));
        DrugComponentService service = new DrugComponentService(componentRepo, drugRepo, catalogService, catalogRepo);

        DrugComponentResponse r = service.add(prep.getId(),
            new DrugComponentRequest(c.getId(), null, ComponentRole.DILUENT, new java.math.BigDecimal("100"), "mL", null), TENANT);
        assertThat(r.catalog().name()).contains("sodium");

        assertStatus(() -> service.add(prep.getId(), new DrugComponentRequest(null, null, ComponentRole.DILUENT, null, null, null), TENANT),
            HttpStatus.BAD_REQUEST);
        assertStatus(() -> service.add(prep.getId(), new DrugComponentRequest(c.getId(), UUID.randomUUID(), ComponentRole.DILUENT, null, null, null), TENANT),
            HttpStatus.BAD_REQUEST);

        DrugComponent existing = new DrugComponent();
        existing.setCatalogId(c.getId());
        when(componentRepo.findByDrugIdAndTenantIdAndDeletedFalse(prep.getId(), TENANT)).thenReturn(List.of(existing));
        assertStatus(() -> service.add(prep.getId(), new DrugComponentRequest(c.getId(), null, ComponentRole.DILUENT, null, null, null), TENANT),
            HttpStatus.CONFLICT);
    }

    @Test
    @DisplayName("Préparation : composant d'une autre étude, d'un autre tenant ou soi-même refusés")
    void componentRestrictions() {
        InvestigationalDrug prep = drug("S1");
        InvestigationalDrug otherStudy = drug("S2");
        when(drugRepo.findById(prep.getId())).thenReturn(Optional.of(prep));
        when(drugRepo.findById(otherStudy.getId())).thenReturn(Optional.of(otherStudy));
        UUID foreign = UUID.randomUUID();
        InvestigationalDrug foreignDrug = drug("S1");
        foreignDrug.setTenantId("autre");
        when(drugRepo.findById(foreign)).thenReturn(Optional.of(foreignDrug));
        DrugComponentService service = new DrugComponentService(componentRepo, drugRepo, mock(CatalogService.class), catalogRepo);

        assertStatus(() -> service.add(prep.getId(), new DrugComponentRequest(null, prep.getId(), ComponentRole.ACTIVE, null, null, null), TENANT),
            HttpStatus.BAD_REQUEST);
        assertStatus(() -> service.add(prep.getId(), new DrugComponentRequest(null, otherStudy.getId(), ComponentRole.ACTIVE, null, null, null), TENANT),
            HttpStatus.BAD_REQUEST);
        assertThatThrownBy(() -> service.add(prep.getId(), new DrugComponentRequest(null, foreign, ComponentRole.ACTIVE, null, null, null), TENANT))
            .isInstanceOf(PharmacyNotFoundException.class);
    }
}
