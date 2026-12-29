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
import be.clinitrak.document.exception.StorageException;
import be.clinitrak.document.mapper.DocumentMapper;
import be.clinitrak.document.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.thymeleaf.context.Context;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.xhtmlrenderer.pdf.ITextRenderer;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Service métier du document-service : upload avec versioning, téléchargement, suppression logique et génération de PDF.
 *
 * <p><b>Isolation par tenant</b> : chaque opération est limitée au tenant du jeton ({@link TenantContext}) ; un document
 * d'un autre établissement est « introuvable » (404), jamais « interdit », pour ne pas révéler son existence.
 *
 * <p><b>Versions</b> : le premier fichier d'une série (même étude, module, type et nom d'origine) est la racine ;
 * les versions suivantes y sont rattachées ({@code parentDocumentId} = racine) et numérotées 2, 3, …
 *
 * <p><b>Conservation</b> : la suppression est logique et l'objet reste dans le stockage (documents de recherche
 * clinique soumis à conservation) ; la purge physique est une décision à part.
 */
@Slf4j
@Service
@Transactional
@RequiredArgsConstructor
public class DocumentService {

    private static final String DEFAULT_BUCKET = "clinitrak-documents";
    private static final Pattern TEMPLATE_NAME = Pattern.compile("[a-z0-9][a-z0-9-]{0,60}");
    private static final Pattern SAFE_EXTENSION = Pattern.compile("\\.[A-Za-z0-9]{1,10}");
    private static final int MAX_NAME_LENGTH = 200;

    private final DocumentRepository documentRepository;
    private final DocumentStorageService storageService;
    private final DocumentMapper documentMapper;
    private final SpringTemplateEngine templateEngine;

    /**
     * Enregistre un fichier, en nouvelle version si le même fichier existe déjà dans la série.
     *
     * @param file       fichier non vide
     * @param request    métadonnées
     * @param uploadedBy identifiant de l'utilisateur
     * @return le document créé avec son URL de téléchargement
     * @throws DocumentException 400 fichier vide, 403 jeton sans tenant
     */
    public DocumentResponse upload(MultipartFile file, DocumentUploadRequest request, String uploadedBy) {
        String tenantId = requireTenant();
        if (file == null || file.isEmpty()) {
            throw new DocumentException("Le fichier est vide", HttpStatus.BAD_REQUEST);
        }
        String originalFileName = sanitizeName(file.getOriginalFilename(), "document");
        String storedFileName = UUID.randomUUID() + safeExtension(originalFileName);
        String objectKey = buildObjectKey(tenantId, request.studyId(), request.documentType(), storedFileName);

        int version = 1;
        UUID rootId = null;
        List<Document> same = documentRepository.findSameFile(tenantId, request.studyId(), request.moduleSource(),
            request.documentType(), originalFileName);
        if (!same.isEmpty()) {
            Document latest = same.get(0);
            version = latest.getVersion() + 1;
            rootId = latest.getParentDocumentId() != null ? latest.getParentDocumentId() : latest.getId();
        }

        storageService.uploadFile(file, objectKey);

        Document saved = documentRepository.save(Document.builder()
            .tenantId(tenantId)
            .fileName(storedFileName)
            .originalFileName(originalFileName)
            .contentType(file.getContentType())
            .fileSize(file.getSize())
            .bucketName(DEFAULT_BUCKET)
            .objectKey(objectKey)
            .documentType(request.documentType())
            .moduleSource(request.moduleSource())
            .studyId(request.studyId())
            .version(version)
            .parentDocumentId(rootId)
            .uploadedBy(uploadedBy)
            .description(request.description())
            .build());
        log.info("Document uploadé : id={}, version={}, uploadedBy={}", saved.getId(), version, uploadedBy);
        return withDownloadUrl(documentMapper.toResponse(saved), storageService.generatePresignedDownloadUrl(objectKey));
    }

    /**
     * Document du tenant avec une URL de téléchargement présignée (15 minutes).
     *
     * @param id identifiant
     * @return le document
     * @throws DocumentNotFoundException si le document n'existe pas dans ce tenant
     */
    @Transactional(readOnly = true)
    public DocumentResponse download(UUID id) {
        Document document = find(id);
        return withDownloadUrl(documentMapper.toResponse(document),
            storageService.generatePresignedDownloadUrl(document.getObjectKey()));
    }

    /**
     * Liste paginée des documents du tenant.
     *
     * @param studyId  étude (optionnel)
     * @param type     type (optionnel)
     * @param pageable pagination
     * @return page de documents
     */
    @Transactional(readOnly = true)
    public Page<DocumentResponse> findAll(UUID studyId, DocumentType type, Pageable pageable) {
        return documentRepository.findAllByCriteria(requireTenant(), studyId, type, pageable).map(documentMapper::toResponse);
    }

    /**
     * Suppression logique. L'objet stocké est conservé (voir la remarque de conservation de la classe).
     *
     * @param id identifiant
     * @throws DocumentNotFoundException si le document n'existe pas dans ce tenant
     */
    public void delete(UUID id) {
        Document document = find(id);
        document.softDelete();
        documentRepository.save(document);
        log.info("Document supprimé (logique) : id={}", id);
    }

    /**
     * Génère un PDF depuis un modèle Thymeleaf ({@code templates/pdf/<nom>.html}) et le range comme document.
     *
     * @param request     modèle et données
     * @param generatedBy utilisateur
     * @return le PDF enregistré
     * @throws DocumentException 400 si le modèle est invalide, l'étude ou le module illisibles
     */
    public DocumentResponse generatePdf(PdfGenerationRequest request, String generatedBy) {
        String tenantId = requireTenant();
        if (!TEMPLATE_NAME.matcher(request.templateName()).matches()
            || !new ClassPathResource("templates/pdf/" + request.templateName() + ".html").exists()) {
            throw new DocumentException("Modèle de PDF inconnu : " + request.templateName(), HttpStatus.BAD_REQUEST);
        }
        UUID studyId = parseStudyId(request.studyId());
        ModuleSource moduleSource = parseModule(request.moduleSource());

        Context context = new Context();
        if (request.data() != null) {
            request.data().forEach(context::setVariable);
        }
        String html = templateEngine.process("pdf/" + request.templateName(), context);
        byte[] pdf;
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            ITextRenderer renderer = new ITextRenderer();
            renderer.setDocumentFromString(html);
            renderer.layout();
            renderer.createPDF(out);
            pdf = out.toByteArray();
        } catch (Exception ex) {
            throw new StorageException("Erreur lors de la génération du PDF : " + ex.getMessage(), ex);
        }

        String outputName = sanitizeName(request.outputFileName(), "document.pdf");
        String fileName = UUID.randomUUID() + "-" + outputName;
        String objectKey = buildObjectKey(tenantId, studyId, DocumentType.PDF, fileName);
        storageService.uploadBytes(pdf, objectKey, "application/pdf");

        Document saved = documentRepository.save(Document.builder()
            .tenantId(tenantId)
            .fileName(fileName)
            .originalFileName(outputName)
            .contentType("application/pdf")
            .fileSize((long) pdf.length)
            .bucketName(DEFAULT_BUCKET)
            .objectKey(objectKey)
            .documentType(DocumentType.PDF)
            .moduleSource(moduleSource)
            .studyId(studyId)
            .version(1)
            .uploadedBy(generatedBy)
            .description("PDF généré depuis le modèle : " + request.templateName())
            .build());
        log.info("PDF généré : id={}, modèle={}, taille={} octets", saved.getId(), request.templateName(), pdf.length);
        return withDownloadUrl(documentMapper.toResponse(saved), storageService.generatePresignedDownloadUrl(objectKey));
    }

    /**
     * Toutes les versions de la série d'un document, de la plus ancienne à la plus récente. Fonctionne aussi pour
     * les séries créées avant la correction du chaînage (chaque version rattachée à la précédente).
     *
     * @param id une version quelconque de la série
     * @return les versions non supprimées du tenant
     * @throws DocumentNotFoundException si le document n'existe pas dans ce tenant
     */
    @Transactional(readOnly = true)
    public List<DocumentResponse> getVersionHistory(UUID id) {
        String tenantId = requireTenant();
        Document start = find(id);
        // remonter à la racine
        Document root = start;
        Set<UUID> guard = new HashSet<>();
        while (root.getParentDocumentId() != null && guard.add(root.getId())) {
            Document parent = documentRepository.findById(root.getParentDocumentId()).orElse(null);
            if (parent == null || !tenantId.equals(parent.getTenantId())) {
                break;
            }
            root = parent;
        }
        // redescendre toute la série
        List<Document> series = new ArrayList<>();
        List<Document> frontier = List.of(root);
        Set<UUID> seen = new HashSet<>();
        while (!frontier.isEmpty()) {
            List<Document> next = new ArrayList<>();
            for (Document d : frontier) {
                if (seen.add(d.getId())) {
                    if (!d.isDeleted()) {
                        series.add(d);
                    }
                    next.addAll(documentRepository.findChildren(d.getId(), tenantId));
                }
            }
            frontier = next;
        }
        series.sort(java.util.Comparator.comparingInt(Document::getVersion));
        return documentMapper.toResponseList(series);
    }

    // -------------------------------------------------------------------------

    private Document find(UUID id) {
        return documentRepository.findActiveById(id, requireTenant()).orElseThrow(() -> new DocumentNotFoundException(id));
    }

    private static String requireTenant() {
        String tenantId = TenantContext.get();
        if (tenantId == null || tenantId.isBlank()) {
            throw new DocumentException("Jeton sans établissement (claim tenantId manquante)", HttpStatus.FORBIDDEN);
        }
        return tenantId;
    }

    private static String buildObjectKey(String tenantId, UUID studyId, DocumentType type, String fileName) {
        String prefix = studyId != null ? studyId.toString() : "global";
        return tenantId + "/" + prefix + "/" + type.name() + "/" + fileName;
    }

    /** Nom de fichier sans chemin ni caractère de contrôle, borné en longueur. */
    static String sanitizeName(String name, String fallback) {
        if (name == null || name.isBlank()) {
            return fallback;
        }
        String base = name.replace('\\', '/');
        base = base.substring(base.lastIndexOf('/') + 1).replaceAll("[\\p{Cntrl}]", "").trim();
        if (base.isEmpty() || base.equals(".") || base.equals("..")) {
            return fallback;
        }
        return base.length() > MAX_NAME_LENGTH ? base.substring(base.length() - MAX_NAME_LENGTH) : base;
    }

    /** Extension alphanumérique courte, sinon aucune (le nom stocké est un UUID, l'extension ne sert qu'au confort). */
    static String safeExtension(String fileName) {
        int dot = fileName.lastIndexOf('.');
        String ext = dot >= 0 ? fileName.substring(dot) : "";
        return SAFE_EXTENSION.matcher(ext).matches() ? ext : "";
    }

    private static UUID parseStudyId(String studyId) {
        if (studyId == null || studyId.isBlank()) {
            return null;
        }
        try {
            return UUID.fromString(studyId);
        } catch (IllegalArgumentException e) {
            throw new DocumentException("Identifiant d'étude invalide", HttpStatus.BAD_REQUEST);
        }
    }

    private static ModuleSource parseModule(String moduleSource) {
        if (moduleSource == null || moduleSource.isBlank()) {
            return ModuleSource.STUDY;
        }
        try {
            return ModuleSource.valueOf(moduleSource);
        } catch (IllegalArgumentException e) {
            throw new DocumentException("Module source inconnu : " + moduleSource, HttpStatus.BAD_REQUEST);
        }
    }

    private DocumentResponse withDownloadUrl(DocumentResponse original, String downloadUrl) {
        return new DocumentResponse(original.id(), original.fileName(), original.originalFileName(),
            original.documentType(), original.moduleSource(), original.studyId(), original.version(),
            original.uploadedBy(), original.uploadedAt(), downloadUrl, original.fileSize(), original.description());
    }
}
