package be.clinitrak.ethics.module;

import be.clinitrak.ethics.client.StudyServiceClient;
import be.clinitrak.ethics.client.dto.StudyBasicInfo;
import be.clinitrak.ethics.dto.ManualStudyInfo;
import be.clinitrak.ethics.exception.EthicsException;
import be.clinitrak.ethics.service.StudyInfoResolver;
import be.clinitrak.ethics.service.StudyReferenceService;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@DisplayName("StudyInfoResolver — mode intégré / autonome")
class StudyInfoResolverTest {

    private static final UUID ID = UUID.randomUUID();
    private final StudyServiceClient client = mock(StudyServiceClient.class);
    private final StudyReferenceService references = mock(StudyReferenceService.class);
    private final StudyInfoResolver resolver = new StudyInfoResolver(client, references);
    private final ManualStudyInfo manual = new ManualStudyInfo("Titre manuel", "N-1", "ACR", "Dr X", "Promo");
    private final StudyBasicInfo remote = new StudyBasicInfo(ID, "ST-1", "Titre distant", "A", "Dr Y", "S", "ACTIVE");

    @AfterEach
    void clear() {
        ModuleContext.clear();
    }

    @Test
    @DisplayName("CTC actif : study-service fait foi")
    void integrated() {
        ModuleContext.set(Set.of("CTC", "ETHICS"));
        when(client.getStudy(ID)).thenReturn(remote);
        assertThat(resolver.resolve(ID, manual)).isEqualTo(remote);
    }

    @Test
    @DisplayName("CTC actif, study-service en panne : repli manuel si fourni, sinon erreur")
    void integratedFallback() {
        ModuleContext.set(Set.of("CTC"));
        when(client.getStudy(any())).thenThrow(new RuntimeException("503"));
        assertThat(resolver.resolve(ID, manual).title()).isEqualTo("Titre manuel");
        assertThatThrownBy(() -> resolver.resolve(ID, null)).isInstanceOf(EthicsException.class);
    }

    @Test
    @DisplayName("CTC non souscrit : aucun appel inter-service, saisie manuelle utilisée")
    void autonomous() {
        ModuleContext.set(Set.of("ETHICS"));
        StudyBasicInfo info = resolver.resolve(ID, manual);
        assertThat(info.id()).isEqualTo(ID);
        assertThat(info.sponsor()).isEqualTo("Promo");
        verifyNoInteractions(client);
    }

    @Test
    @DisplayName("CTC non souscrit : le référentiel local passe avant la saisie manuelle")
    void autonomousLocalReference() {
        ModuleContext.set(Set.of("ETHICS"));
        when(references.findInfo(ID)).thenReturn(Optional.of(remote));
        assertThat(resolver.resolve(ID, null)).isEqualTo(remote);
        verifyNoInteractions(client);
    }

    @Test
    @DisplayName("CTC actif : copie locale mise à jour, et utilisée si study-service tombe")
    void integratedSyncAndLocalFallback() {
        ModuleContext.set(Set.of("CTC"));
        when(client.getStudy(ID)).thenReturn(remote);
        resolver.resolve(ID, null);
        org.mockito.Mockito.verify(references).syncFromCtc(remote);

        when(client.getStudy(any())).thenThrow(new RuntimeException("503"));
        when(references.findInfo(ID)).thenReturn(Optional.of(remote));
        assertThat(resolver.resolve(ID, null)).isEqualTo(remote);
    }

    @Test
    @DisplayName("CTC non souscrit sans saisie manuelle (ou token sans claim) : erreur explicite")
    void autonomousWithoutManual() {
        assertThatThrownBy(() -> resolver.resolve(ID, null))
            .isInstanceOf(EthicsException.class).hasMessageContaining("CTC");
        verifyNoInteractions(client);
    }
}
