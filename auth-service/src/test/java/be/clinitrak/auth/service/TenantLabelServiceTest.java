package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.entity.TenantLabel;
import be.clinitrak.auth.domain.repository.TenantLabelRepository;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.exception.InvalidRequestException;
import be.clinitrak.auth.exception.ResourceNotFoundException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@DisplayName("Auth — libellés personnalisés par tenant")
class TenantLabelServiceTest {

    TenantLabelRepository labels = mock(TenantLabelRepository.class);
    TenantRepository tenants = mock(TenantRepository.class);
    TenantLabelService service = new TenantLabelService(labels, tenants);
    UUID tenantId = UUID.randomUUID();

    private void tenantExists() {
        when(tenants.findById(tenantId)).thenReturn(Optional.of(mock(Tenant.class)));
    }

    @Test
    @DisplayName("Lecture : uniquement les libellés du tenant, triés par clé")
    void get() {
        when(labels.findByTenantId(tenantId)).thenReturn(List.of(
            TenantLabel.builder().tenantId(tenantId).labelKey("billing.invoice.study").labelText("Protocole").build(),
            TenantLabel.builder().tenantId(tenantId).labelKey("billing.invoice.customer").labelText("Sponsor").build()));
        assertThat(service.get(tenantId)).containsExactly(Map.entry("billing.invoice.customer", "Sponsor"), Map.entry("billing.invoice.study", "Protocole"));
    }

    @Test
    @DisplayName("Remplacement : supprime l'existant puis enregistre les nouveaux (texte nettoyé), avec l'auteur")
    void replace() {
        tenantExists();
        Map<String, String> out = service.replace(tenantId, Map.of("billing.invoice.customer", "  Sponsor  "), "admin@x");
        assertThat(out).containsEntry("billing.invoice.customer", "Sponsor");
        var order = inOrder(labels);
        order.verify(labels).deleteByTenantId(tenantId);
        @SuppressWarnings("unchecked") ArgumentCaptor<List<TenantLabel>> captor = ArgumentCaptor.forClass(List.class);
        order.verify(labels).saveAll(captor.capture());
        assertThat(captor.getValue()).singleElement().satisfies(l -> {
            assertThat(l.getTenantId()).isEqualTo(tenantId);
            assertThat(l.getLabelText()).isEqualTo("Sponsor");
            assertThat(l.getCreatedBy()).isEqualTo("admin@x");
        });
    }

    @Test
    @DisplayName("Map vide : toute personnalisation est supprimée")
    void clearAll() {
        tenantExists();
        assertThat(service.replace(tenantId, Map.of(), "a")).isEmpty();
        verify(labels).deleteByTenantId(tenantId);
    }

    @Test
    @DisplayName("Validation : clé mal formée, texte vide, trop long ou avec caractère de contrôle, trop de libellés → 400 sans rien modifier")
    void validation() {
        tenantExists();
        for (String badKey : List.of("customer", "Billing.x.y", "billing..x", "billing.x y", "billing.<script>", "")) {
            assertThatThrownBy(() -> service.replace(tenantId, Map.of(badKey, "ok"), "a")).as(badKey).isInstanceOf(InvalidRequestException.class);
        }
        for (String badText : List.of("", "   ", "x".repeat(81), "a\nb", "a\u0000b")) {
            assertThatThrownBy(() -> service.replace(tenantId, Map.of("billing.invoice.customer", badText), "a")).as(badText).isInstanceOf(InvalidRequestException.class);
        }
        Map<String, String> many = new HashMap<>();
        for (int i = 0; i <= TenantLabelService.MAX_LABELS; i++) {
            many.put("billing.invoice.k" + i, "x");
        }
        assertThatThrownBy(() -> service.replace(tenantId, many, "a")).isInstanceOf(InvalidRequestException.class);
        verify(labels, never()).deleteByTenantId(any());
        verify(labels, never()).saveAll(any());
    }

    @Test
    @DisplayName("Tenant inconnu : 404")
    void unknownTenant() {
        when(tenants.findById(tenantId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.replace(tenantId, Map.of(), "a")).isInstanceOf(ResourceNotFoundException.class);
    }
}
