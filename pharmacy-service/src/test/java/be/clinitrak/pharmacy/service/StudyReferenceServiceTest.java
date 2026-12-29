package be.clinitrak.pharmacy.service;

import be.clinitrak.pharmacy.domain.entity.StudyReference;
import be.clinitrak.pharmacy.domain.repository.StudyReferenceRepository;
import be.clinitrak.pharmacy.dto.StudyReferenceRequest;
import be.clinitrak.pharmacy.dto.StudyReferenceResponse;
import be.clinitrak.pharmacy.exception.PharmacyException;
import be.clinitrak.pharmacy.exception.PharmacyNotFoundException;
import be.clinitrak.pharmacy.module.ModuleContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DisplayName("StudyReferenceService (pharmacie) — référentiel d'études local")
class StudyReferenceServiceTest {

    private static final String TENANT = "tenant-1";
    private final StudyReferenceRepository repo = mock(StudyReferenceRepository.class);
    private final StudyReferenceService service = new StudyReferenceService(repo);
    private final StudyReferenceRequest req = new StudyReferenceRequest("Titre", "N-1", "ACR", "Dr X", "Promo");

    @BeforeEach
    void setUp() {
        when(repo.save(any(StudyReference.class))).thenAnswer(i -> i.getArgument(0));
    }

    @AfterEach
    void clear() {
        ModuleContext.clear();
    }

    @Test
    @DisplayName("création sans CTC : identifiant généré")
    void create() {
        StudyReferenceResponse r = service.create(req, TENANT);
        assertThat(r.studyId()).isNotBlank();
        assertThat(r.title()).isEqualTo("Titre");
    }

    @Test
    @DisplayName("création refusée (409) si le module CTC est actif")
    void createRefusedWithCtc() {
        ModuleContext.set(Set.of("CTC"));
        assertThatThrownBy(() -> service.create(req, TENANT)).isInstanceOf(PharmacyException.class);
        verify(repo, never()).save(any());
    }

    @Test
    @DisplayName("requireKnownStudy : inconnue refusée sans CTC, ignorée avec CTC, connue acceptée")
    void requireKnown() {
        when(repo.findByTenantIdAndStudyIdAndDeletedFalse(TENANT, "S1")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.requireKnownStudy("S1", TENANT)).isInstanceOf(PharmacyNotFoundException.class);

        when(repo.findByTenantIdAndStudyIdAndDeletedFalse(TENANT, "S2")).thenReturn(Optional.of(new StudyReference()));
        assertThatCode(() -> service.requireKnownStudy("S2", TENANT)).doesNotThrowAnyException();

        ModuleContext.set(Set.of("CTC"));
        assertThatCode(() -> service.requireKnownStudy("S1", TENANT)).doesNotThrowAnyException();
    }
}
