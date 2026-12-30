package be.clinitrak.exchange.service;

import be.clinitrak.exchange.domain.entity.ExchangeDestination;
import be.clinitrak.exchange.domain.repository.ExchangeDestinationRepository;
import be.clinitrak.exchange.dto.ExchangeDestinationAdminResponse;
import be.clinitrak.exchange.dto.ExchangeDestinationCreateRequest;
import be.clinitrak.exchange.dto.ExchangeDestinationUpdateRequest;
import be.clinitrak.exchange.exception.ExchangeException;
import jakarta.validation.Validation;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Destinations configurables : provisionnement, validation du code, rôles, CTC non désactivable, isolation par tenant. */
@DisplayName("Exchange — destinations configurables")
class ExchangeDestinationServiceTest {

    private static final String T1 = UUID.randomUUID().toString();
    private static final String T2 = UUID.randomUUID().toString();

    final List<ExchangeDestination> store = new ArrayList<>();
    ExchangeDestinationRepository repo = mock(ExchangeDestinationRepository.class);
    ExchangeDestinationService service;

    @BeforeEach
    void setUp() {
        when(repo.save(any())).thenAnswer(i -> {
            ExchangeDestination d = i.getArgument(0);
            if (d.getId() == null) {
                d.setId(UUID.randomUUID());
                store.add(d);
            }
            return d;
        });
        when(repo.countByTenantIdAndDeletedFalse(anyString())).thenAnswer(i -> store.stream().filter(d -> d.getTenantId().equals(i.getArgument(0))).count());
        when(repo.findByTenantIdAndDeletedFalseOrderBySortOrderAscLabelAsc(anyString())).thenAnswer(i -> store.stream()
            .filter(d -> d.getTenantId().equals(i.getArgument(0))).sorted(java.util.Comparator.comparingInt(ExchangeDestination::getSortOrder)).toList());
        when(repo.findByTenantIdAndCodeAndDeletedFalse(anyString(), anyString())).thenAnswer(i -> store.stream()
            .filter(d -> d.getTenantId().equals(i.getArgument(0)) && d.getCode().equals(i.getArgument(1))).findFirst());
        when(repo.findByIdAndTenantIdAndDeletedFalse(any(), anyString())).thenAnswer(i -> store.stream()
            .filter(d -> d.getTenantId().equals(i.getArgument(1)) && d.getId().equals(i.getArgument(0))).findFirst());
        service = new ExchangeDestinationService(repo, mock(PlatformTransactionManager.class));
    }

    @Test
    @DisplayName("premier accès : quatre destinations par défaut ; CTC et comité actifs, pharmacie et facturation inactives ; une seule fois")
    void provisionsDefaults() {
        assertThat(service.listAll(T1)).extracting(ExchangeDestinationAdminResponse::code)
            .containsExactly("CTC", "ETHICS_COMMITTEE", "PHARMACY", "BILLING");
        assertThat(service.listActive(T1)).extracting(d -> d.code()).containsExactly("CTC", "ETHICS_COMMITTEE");
        assertThat(service.recipientRoles(T1, "ETHICS_COMMITTEE")).containsExactlyInAnyOrder("ROLE_CE_SECRETARY", "ROLE_CE_COORDINATOR");
        assertThat(service.recipientRoles(T1, "PHARMACY")).containsExactly("ROLE_PHARMACIST");
        assertThat(service.recipientRoles(T1, "BILLING")).containsExactly("ROLE_CTC_COFI");
        service.listAll(T1);
        assertThat(store).hasSize(4);
    }

    @Test
    @DisplayName("code validé contre les destinations actives du tenant : défaut CTC, minuscules acceptées, inconnue ou inactive refusée (400)")
    void validatesCode() {
        assertThat(service.resolveForCreate(null, T1)).isEqualTo("CTC");
        assertThat(service.resolveForCreate(" ", T1)).isEqualTo("CTC");
        assertThat(service.resolveForCreate("ethics_committee", T1)).isEqualTo("ETHICS_COMMITTEE");
        for (String bad : List.of("PHARMACY", "NOPE")) {
            assertThatThrownBy(() -> service.resolveForCreate(bad, T1)).isInstanceOf(ExchangeException.class)
                .satisfies(e -> assertThat(((ExchangeException) e).getStatus()).isEqualTo(HttpStatus.BAD_REQUEST));
        }
    }

    @Test
    @DisplayName("isolation : une destination créée dans un tenant n'existe pas dans un autre ; un identifiant d'un autre tenant est introuvable")
    void tenantIsolation() {
        ExchangeDestinationAdminResponse created = service.create(new ExchangeDestinationCreateRequest("LAB", "Laboratoire", null,
            List.of("ROLE_CTC_CRA"), 50, true), T1);
        assertThat(service.resolveForCreate("LAB", T1)).isEqualTo("LAB");
        assertThatThrownBy(() -> service.resolveForCreate("LAB", T2)).isInstanceOf(ExchangeException.class);
        assertThatThrownBy(() -> service.update(created.id(), new ExchangeDestinationUpdateRequest("X", null, List.of("ROLE_CTC_CRA"), 1, true), T2))
            .isInstanceOf(be.clinitrak.exchange.exception.ExchangeNotFoundException.class);
        assertThat(service.listActive(T2)).extracting(d -> d.code()).doesNotContain("LAB");
    }

    @Test
    @DisplayName("création : code unique par tenant (409), rôles contrôlés (pas SUPER_ADMIN ni inconnu, préfixe ROLE_ facultatif)")
    void createRules() {
        assertThatThrownBy(() -> service.create(new ExchangeDestinationCreateRequest("CTC", "Doublon", null, List.of("ROLE_CTC_PM"), 0, true), T1))
            .isInstanceOf(ExchangeException.class)
            .satisfies(e -> assertThat(((ExchangeException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT));
        for (String bad : List.of("ROLE_SUPER_ADMIN", "SUPER_ADMIN", "ROLE_ADMIN_TENANT", "ROLE_EXTERNAL", "ROLE_INCONNU")) {
            assertThatThrownBy(() -> service.create(new ExchangeDestinationCreateRequest("X1", "X", null, List.of(bad), 0, true), T1))
                .isInstanceOf(ExchangeException.class)
                .satisfies(e -> assertThat(((ExchangeException) e).getStatus()).isEqualTo(HttpStatus.BAD_REQUEST));
        }
        assertThat(service.create(new ExchangeDestinationCreateRequest("QA", "Qualité", " Contrôle ", List.of("ctc_pm", "ROLE_CTC_PM"), null, null), T1))
            .satisfies(d -> {
                assertThat(d.recipientRoles()).containsExactly("ROLE_CTC_PM");
                assertThat(d.active()).isTrue();
                assertThat(d.description()).isEqualTo("Contrôle");
            });
    }

    @Test
    @DisplayName("modification : libellé, ordre, rôles et activation ; le code ne change pas ; CTC ne peut pas être désactivée (409)")
    void updateRules() {
        ExchangeDestinationAdminResponse pharmacy = service.listAll(T1).stream().filter(d -> d.code().equals("PHARMACY")).findFirst().orElseThrow();
        ExchangeDestinationAdminResponse updated = service.update(pharmacy.id(),
            new ExchangeDestinationUpdateRequest("Pharmacie hospitalière", "d", List.of("ROLE_PHARMACIST", "ROLE_CTC_PM"), 5, true), T1);
        assertThat(updated.code()).isEqualTo("PHARMACY");
        assertThat(updated.active()).isTrue();
        assertThat(service.resolveForCreate("PHARMACY", T1)).isEqualTo("PHARMACY");
        assertThat(service.labelOf(T1, "PHARMACY")).isEqualTo("Pharmacie hospitalière");

        ExchangeDestinationAdminResponse ctc = service.listAll(T1).stream().filter(d -> d.code().equals("CTC")).findFirst().orElseThrow();
        assertThatThrownBy(() -> service.update(ctc.id(), new ExchangeDestinationUpdateRequest("CTC", null, List.of("ROLE_CTC_MANAGER"), 1, false), T1))
            .isInstanceOf(ExchangeException.class)
            .satisfies(e -> assertThat(((ExchangeException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT));
    }

    @Test
    @DisplayName("destination inactive : plus proposée au portail mais sa file reste résolue pour les demandes existantes ; ancien rattachement par slug : aucune destination")
    void inactiveStillResolvesQueue() {
        ExchangeDestinationAdminResponse ce = service.listAll(T1).stream().filter(d -> d.code().equals("ETHICS_COMMITTEE")).findFirst().orElseThrow();
        service.update(ce.id(), new ExchangeDestinationUpdateRequest("Comité", null, List.of("ROLE_CE_SECRETARY"), 20, false), T1);
        assertThat(service.listActive(T1)).extracting(d -> d.code()).containsExactly("CTC");
        assertThat(service.recipientRoles(T1, "ETHICS_COMMITTEE")).containsExactly("ROLE_CE_SECRETARY");
        assertThat(service.find("saintluc", "CTC")).isEmpty();
    }

    @Test
    @DisplayName("validation des DTO : code en majuscules, libellé et rôles obligatoires")
    void dtoValidation() {
        var v = Validation.buildDefaultValidatorFactory().getValidator();
        assertThat(v.validate(new ExchangeDestinationCreateRequest("lab", "L", null, List.of("ROLE_CTC_PM"), null, null))).isNotEmpty();
        assertThat(v.validate(new ExchangeDestinationCreateRequest("LAB", " ", null, List.of("ROLE_CTC_PM"), null, null))).isNotEmpty();
        assertThat(v.validate(new ExchangeDestinationCreateRequest("LAB", "L", null, List.of(), null, null))).isNotEmpty();
        assertThat(v.validate(new ExchangeDestinationCreateRequest("LAB", "L", null, List.of("ROLE_CTC_PM"), null, null))).isEmpty();
    }
}
