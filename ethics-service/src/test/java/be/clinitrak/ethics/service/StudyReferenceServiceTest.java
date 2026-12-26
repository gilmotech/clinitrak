package be.clinitrak.ethics.service;

import be.clinitrak.ethics.client.dto.StudyBasicInfo;
import be.clinitrak.ethics.domain.entity.StudyReference;
import be.clinitrak.ethics.domain.repository.StudyReferenceRepository;
import be.clinitrak.ethics.dto.ManualStudyInfo;
import be.clinitrak.ethics.dto.StudyReferenceResponse;
import be.clinitrak.ethics.exception.EthicsException;
import be.clinitrak.ethics.exception.EthicsNotFoundException;
import be.clinitrak.ethics.module.ModuleContext;
import be.clinitrak.ethics.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DisplayName("StudyReferenceService — référentiel d'études local")
class StudyReferenceServiceTest {

    private static final UUID TENANT = UUID.randomUUID();
    private final StudyReferenceRepository repo = mock(StudyReferenceRepository.class);
    private final StudyReferenceService service = new StudyReferenceService(repo);
    private final ManualStudyInfo info = new ManualStudyInfo("Titre", "N-1", "ACR", "Dr X", "Promo");

    @BeforeEach
    void setUp() {
        TenantContext.setTenantId(TENANT.toString());
        when(repo.save(any(StudyReference.class))).thenAnswer(i -> i.getArgument(0));
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
        ModuleContext.clear();
    }

    @Test
    @DisplayName("création manuelle sans CTC : identifiant généré, source MANUAL")
    void createManual() {
        StudyReferenceResponse r = service.create(info);
        assertThat(r.studyId()).isNotNull();
        assertThat(r.source()).isEqualTo("MANUAL");
        assertThat(r.title()).isEqualTo("Titre");
    }

    @Test
    @DisplayName("création manuelle refusée si le module CTC est actif")
    void createRefusedWithCtc() {
        ModuleContext.set(Set.of("CTC"));
        assertThatThrownBy(() -> service.create(info)).isInstanceOf(EthicsException.class);
        verify(repo, never()).save(any());
    }

    @Test
    @DisplayName("une étude issue du CTC n'est pas modifiable ici")
    void ctcCopyReadOnly() {
        UUID id = UUID.randomUUID();
        StudyReference ref = new StudyReference();
        ref.setStudyId(id);
        ref.setTitle("t");
        ref.setSource(StudyReference.Source.CTC);
        when(repo.findByTenantIdAndStudyIdAndDeletedFalse(TENANT, id)).thenReturn(Optional.of(ref));
        assertThatThrownBy(() -> service.update(id, info)).isInstanceOf(EthicsException.class);
    }

    @Test
    @DisplayName("requireKnownStudy : étude inconnue refusée sans CTC, ignorée avec CTC")
    void requireKnown() {
        UUID id = UUID.randomUUID();
        when(repo.findByTenantIdAndStudyIdAndDeletedFalse(TENANT, id)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.requireKnownStudy(id)).isInstanceOf(EthicsNotFoundException.class);
        ModuleContext.set(Set.of("CTC"));
        assertThatCode(() -> service.requireKnownStudy(id)).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("syncFromCtc : crée puis met à jour la copie locale (source CTC)")
    void syncFromCtc() {
        UUID id = UUID.randomUUID();
        when(repo.findByTenantIdAndStudyIdAndDeletedFalse(TENANT, id)).thenReturn(Optional.empty());
        service.syncFromCtc(new StudyBasicInfo(id, "ST-1", "Titre CTC", "A", "Dr Y", "S", "ACTIVE"));
        org.mockito.ArgumentCaptor<StudyReference> cap = org.mockito.ArgumentCaptor.forClass(StudyReference.class);
        verify(repo).save(cap.capture());
        assertThat(cap.getValue().getSource()).isEqualTo(StudyReference.Source.CTC);
        assertThat(cap.getValue().getStudyId()).isEqualTo(id);
        assertThat(cap.getValue().getTenantId()).isEqualTo(TENANT);
    }
}
