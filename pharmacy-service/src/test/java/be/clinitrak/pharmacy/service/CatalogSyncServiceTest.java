package be.clinitrak.pharmacy.service;

import be.clinitrak.pharmacy.domain.entity.CatalogItem;
import be.clinitrak.pharmacy.domain.enums.CatalogKind;
import be.clinitrak.pharmacy.domain.enums.CatalogSource;
import be.clinitrak.pharmacy.domain.enums.DrugForm;
import be.clinitrak.pharmacy.domain.repository.CatalogItemRepository;
import be.clinitrak.pharmacy.dto.CatalogSyncResult;
import be.clinitrak.pharmacy.exception.PharmacyException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Moteur de synchronisation avec une source officielle (testé avec un connecteur factice). */
@ExtendWith(MockitoExtension.class)
@DisplayName("Catalogue — synchronisation source officielle")
class CatalogSyncServiceTest {

    @Mock CatalogItemRepository repo;

    private static CatalogSourceConnector.Entry entry(String id, String name) {
        return new CatalogSourceConnector.Entry(id, name, null, null, null, DrugForm.SOLUTION, null, null, CatalogKind.DILUENT);
    }

    private static CatalogSourceConnector source(List<CatalogSourceConnector.Entry> entries) {
        return new CatalogSourceConnector() {
            @Override public String name() { return "fake"; }
            @Override public List<Entry> fetch() { return entries; }
        };
    }

    private static CatalogItem official(String id, String name, boolean active) {
        CatalogItem c = new CatalogItem();
        c.setSource(CatalogSource.OFFICIAL);
        c.setSourceId(id);
        c.setName(name);
        c.setForm(DrugForm.SOLUTION);
        c.setKind(CatalogKind.DILUENT);
        c.setActive(active);
        return c;
    }

    @Test
    @DisplayName("Aucune source configurée : 409")
    void noConnector() {
        assertThatThrownBy(() -> new CatalogSyncService(repo, List.<CatalogSourceConnector>of()).syncAll(false))
            .isInstanceOf(PharmacyException.class)
            .extracting(e -> ((PharmacyException) e).getStatus()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    @DisplayName("Création, mise à jour, réactivation et désactivation des entrées")
    void upsertAndDeactivate() {
        CatalogItem unchanged = official("A", "NaCl 0,9 %", true);
        CatalogItem renamed = official("B", "Ancien nom", true);
        CatalogItem back = official("C", "Revenu", false);
        CatalogItem gone = official("D", "Retiré", true);
        CatalogItem keep1 = official("E", "E", true);
        CatalogItem keep2 = official("F", "F", true);
        when(repo.findByTenantIdIsNullAndSource(CatalogSource.OFFICIAL)).thenReturn(List.of(unchanged, renamed, back, gone, keep1, keep2));
        List<CatalogSourceConnector.Entry> snapshot = new ArrayList<>(List.of(entry("A", "NaCl 0,9 %"), entry("B", "Nouveau nom"),
            entry("C", "Revenu"), entry("E", "E"), entry("F", "F"), entry("G", "Nouveau")));

        CatalogSyncResult r = new CatalogSyncService(repo, List.of(source(snapshot))).syncAll(false);

        assertThat(r.created()).isEqualTo(1);
        assertThat(r.updated()).isEqualTo(2); // B renommé, C réactivé
        assertThat(r.deactivated()).isEqualTo(1);
        assertThat(renamed.getName()).isEqualTo("Nouveau nom");
        assertThat(back.isActive()).isTrue();
        assertThat(gone.isActive()).isFalse();
        assertThat(unchanged.getSourceSyncedAt()).isNotNull();
    }

    @Test
    @DisplayName("Instantané vide ou désactivation massive : abandonné sans rien écrire ; force passe outre")
    void guards() {
        when(repo.findByTenantIdIsNullAndSource(CatalogSource.OFFICIAL))
            .thenReturn(List.of(official("A", "A", true), official("B", "B", true), official("C", "C", true)));

        assertThatThrownBy(() -> new CatalogSyncService(repo, List.of(source(List.of()))).syncAll(false))
            .isInstanceOf(PharmacyException.class);
        CatalogSyncService truncated = new CatalogSyncService(repo, List.of(source(List.of(entry("A", "A")))));
        assertThatThrownBy(() -> truncated.syncAll(false)).isInstanceOf(PharmacyException.class);
        verify(repo, never()).save(any());

        assertThat(truncated.syncAll(true).deactivated()).isEqualTo(2);
    }

    @Test
    @DisplayName("Entrée invalide ou identifiant en double : abandonné")
    void invalidSnapshot() {
        assertThatThrownBy(() -> new CatalogSyncService(repo, List.of(source(List.of(entry(" ", "X"))))).syncAll(false))
            .isInstanceOf(PharmacyException.class);
        assertThatThrownBy(() -> new CatalogSyncService(repo, List.of(source(List.of(entry("A", "X"), entry("A", "Y"))))).syncAll(false))
            .isInstanceOf(PharmacyException.class);
    }
}
