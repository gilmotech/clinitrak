package be.clinitrak.document.service;

import be.clinitrak.document.domain.entity.Document;
import be.clinitrak.document.domain.enums.DocumentType;
import be.clinitrak.document.domain.enums.ModuleSource;
import be.clinitrak.document.domain.repository.DocumentRepository;
import be.clinitrak.document.dto.DocumentResponse;
import be.clinitrak.document.dto.DocumentUploadRequest;
import be.clinitrak.document.dto.PdfGenerationRequest;
import be.clinitrak.document.exception.DocumentException;
import be.clinitrak.document.exception.DocumentNotFoundException;
import be.clinitrak.document.mapper.DocumentMapper;
import be.clinitrak.document.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.thymeleaf.spring6.SpringTemplateEngine;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** Isolation par tenant, chaînage des versions et nettoyage des entrées du document-service. */
@ExtendWith(MockitoExtension.class)
@DisplayName("Documents — règles métier")
class DocumentServiceRulesTest {

    @Mock DocumentRepository repo;
    @Mock DocumentStorageService storage;
    @Mock DocumentMapper mapper;
    @Mock SpringTemplateEngine templates;
    DocumentService service;

    @BeforeEach
    void setUp() {
        service = new DocumentService(repo, storage, mapper, templates);
        TenantContext.set("t1");
        lenient().when(mapper.toResponse(any())).thenReturn(mock(DocumentResponse.class));
        lenient().when(repo.save(any())).thenAnswer(i -> i.getArgument(0));
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private static Document doc(UUID id, String tenant, int version, UUID parent) {
        Document d = Document.builder().tenantId(tenant).version(version).parentDocumentId(parent)
            .objectKey("k").originalFileName("a.pdf").build();
        d.setId(id);
        return d;
    }

    @Test
    @DisplayName("Sans claim tenantId : 403 ; document d'un autre tenant : 404 (existence non révélée)")
    void tenantIsolation() {
        UUID id = UUID.randomUUID();
        when(repo.findActiveById(id, "t1")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.download(id)).isInstanceOf(DocumentNotFoundException.class);
        assertThatThrownBy(() -> service.delete(id)).isInstanceOf(DocumentNotFoundException.class);

        TenantContext.clear();
        assertThatThrownBy(() -> service.download(id)).isInstanceOf(DocumentException.class);
        assertThatThrownBy(() -> service.findAll(null, null, null)).isInstanceOf(DocumentException.class);
        verify(repo, never()).findById(any());
    }

    @Test
    @DisplayName("Suppression : logique, l'objet stocké est conservé")
    void deleteKeepsObject() {
        UUID id = UUID.randomUUID();
        Document d = doc(id, "t1", 1, null);
        when(repo.findActiveById(id, "t1")).thenReturn(Optional.of(d));
        service.delete(id);
        assertThat(d.isDeleted()).isTrue();
        verify(storage, never()).deleteObject(any());
    }

    @Test
    @DisplayName("Upload : le tenant est écrit, la clé de stockage est préfixée, nom et extension nettoyés")
    void uploadSanitizes() {
        var file = new MockMultipartFile("file", "../../autre/rapport.p/../df", "application/pdf", new byte[]{1});
        service.upload(file, new DocumentUploadRequest(null, ModuleSource.STUDY, DocumentType.PDF, null), "u@h.test");

        ArgumentCaptor<Document> saved = ArgumentCaptor.forClass(Document.class);
        verify(repo).save(saved.capture());
        Document d = saved.getValue();
        assertThat(d.getTenantId()).isEqualTo("t1");
        assertThat(d.getObjectKey()).startsWith("t1/global/PDF/").doesNotContain("..");
        assertThat(d.getOriginalFileName()).doesNotContain("/");
        assertThat(d.getFileName()).matches("[0-9a-f-]{36}(\\.[A-Za-z0-9]{1,10})?");
    }

    @Test
    @DisplayName("Upload d'un fichier vide refusé")
    void emptyFile() {
        var file = new MockMultipartFile("file", "a.pdf", "application/pdf", new byte[0]);
        assertThatThrownBy(() -> service.upload(file, new DocumentUploadRequest(null, ModuleSource.STUDY, DocumentType.PDF, null), "u"))
            .isInstanceOf(DocumentException.class);
        verify(storage, never()).uploadFile(any(), any());
    }

    @Test
    @DisplayName("Versions : numéro suivant, rattaché à la racine (et non à la version précédente)")
    void versionsAttachToRoot() {
        UUID rootId = UUID.randomUUID();
        Document v2 = doc(UUID.randomUUID(), "t1", 2, rootId);
        when(repo.findSameFile(eq("t1"), any(), eq(ModuleSource.STUDY), eq(DocumentType.PDF), eq("a.pdf"))).thenReturn(List.of(v2));

        service.upload(new MockMultipartFile("file", "a.pdf", "application/pdf", new byte[]{1}),
            new DocumentUploadRequest(null, ModuleSource.STUDY, DocumentType.PDF, null), "u");

        ArgumentCaptor<Document> saved = ArgumentCaptor.forClass(Document.class);
        verify(repo).save(saved.capture());
        assertThat(saved.getValue().getVersion()).isEqualTo(3);
        assertThat(saved.getValue().getParentDocumentId()).isEqualTo(rootId);
    }

    @Test
    @DisplayName("Historique : série complète même pour une ancienne chaîne v1←v2←v3, triée par version")
    void historyOfLegacyChain() {
        Document v1 = doc(UUID.randomUUID(), "t1", 1, null);
        Document v2 = doc(UUID.randomUUID(), "t1", 2, v1.getId());
        Document v3 = doc(UUID.randomUUID(), "t1", 3, v2.getId());
        when(repo.findActiveById(v3.getId(), "t1")).thenReturn(Optional.of(v3));
        when(repo.findById(v2.getId())).thenReturn(Optional.of(v2));
        when(repo.findById(v1.getId())).thenReturn(Optional.of(v1));
        when(repo.findChildren(v1.getId(), "t1")).thenReturn(List.of(v2));
        when(repo.findChildren(v2.getId(), "t1")).thenReturn(List.of(v3));
        when(repo.findChildren(v3.getId(), "t1")).thenReturn(List.of());
        when(mapper.toResponseList(any())).thenAnswer(i -> ((List<?>) i.getArgument(0)).stream().map(x -> mock(DocumentResponse.class)).toList());

        assertThat(service.getVersionHistory(v3.getId())).hasSize(3);
    }

    @Test
    @DisplayName("PDF : nom de modèle hors liste, étude ou module invalides → 400")
    void pdfInputs() {
        assertThatThrownBy(() -> service.generatePdf(new PdfGenerationRequest("../../etc/passwd", Map.of(), "x.pdf", null, null), "u"))
            .isInstanceOf(DocumentException.class);
        assertThatThrownBy(() -> service.generatePdf(new PdfGenerationRequest("inexistant", Map.of(), "x.pdf", null, null), "u"))
            .isInstanceOf(DocumentException.class);
        assertThatThrownBy(() -> service.generatePdf(new PdfGenerationRequest("default", Map.of(), "x.pdf", "pas-un-uuid", null), "u"))
            .isInstanceOf(DocumentException.class);
        assertThatThrownBy(() -> service.generatePdf(new PdfGenerationRequest("default", Map.of(), "x.pdf", null, "NOPE"), "u"))
            .isInstanceOf(DocumentException.class);
    }
}
