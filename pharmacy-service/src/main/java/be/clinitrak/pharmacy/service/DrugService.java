package be.clinitrak.pharmacy.service;

import be.clinitrak.fields.CustomFields;
import be.clinitrak.pharmacy.domain.entity.InvestigationalDrug;
import be.clinitrak.pharmacy.domain.enums.DrugRegulatoryStatus;
import be.clinitrak.pharmacy.domain.repository.InvestigationalDrugRepository;
import be.clinitrak.pharmacy.dto.DrugCreateRequest;
import be.clinitrak.pharmacy.dto.DrugResponse;
import be.clinitrak.pharmacy.exception.PharmacyNotFoundException;
import be.clinitrak.pharmacy.mapper.PharmacyMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/**
 * Service métier pour la gestion des médicaments expérimentaux.
 *
 * <p>Gère le cycle de vie des médicaments : création, consultation.
 * Le code de randomisation est chiffré avant persistance via {@link EncryptionService}.
 */
@Slf4j
@Service
@Transactional
@RequiredArgsConstructor
public class DrugService {

    private final InvestigationalDrugRepository repository;
    private final PharmacyMapper mapper;
    private final EncryptionService encryptionService;
    private final StudyReferenceService studyReferenceService;
    private final CustomFields customFields;
    private final CatalogService catalogService;

    /** Type d'objet des champs configurables de ce service. */
    public static final String OBJECT_TYPE = "DRUG";

    /** Convertit le médicament en réponse en ne gardant que les champs configurables lisibles par l'appelant. */
    private DrugResponse toResponse(InvestigationalDrug drug) {
        return mapper.toResponse(drug).withCustomFields(customFields.read(OBJECT_TYPE, drug.getCustomFields()));
    }

    /**
     * Retourne tous les médicaments non supprimés du tenant.
     *
     * @param tenantId identifiant du tenant
     * @return liste des médicaments actifs
     */
    @Transactional(readOnly = true)
    public List<DrugResponse> getAll(String tenantId) {
        return repository.findByTenantIdAndDeletedFalse(tenantId)
            .stream()
            .map(this::toResponse)
            .toList();
    }

    /**
     * Retourne un médicament par son identifiant.
     *
     * @param id       identifiant UUID du médicament
     * @param tenantId identifiant du tenant
     * @return DTO de réponse
     * @throws PharmacyNotFoundException si le médicament n'existe pas
     */
    @Transactional(readOnly = true)
    public DrugResponse getById(UUID id, String tenantId) {
        InvestigationalDrug drug = repository.findById(id)
            .filter(d -> d.getTenantId().equals(tenantId) && !d.isDeleted())
            .orElseThrow(() -> new PharmacyNotFoundException("Drug", id));
        return toResponse(drug);
    }

    /**
     * Crée un nouveau médicament expérimental.
     *
     * <p>Le statut réglementaire est initialisé à {@link DrugRegulatoryStatus#PENDING}.
     * Le code de randomisation est chiffré si fourni.
     *
     * @param req      données de création
     * @param tenantId identifiant du tenant
     * @return DTO du médicament créé
     */
    public DrugResponse create(DrugCreateRequest req, String tenantId) {
        studyReferenceService.requireKnownStudy(req.studyId(), tenantId);
        InvestigationalDrug drug = new InvestigationalDrug();
        // Les champs saisis priment ; ceux laissés vides sont repris de l'entrée du catalogue choisie.
        var catalogItem = req.catalogId() == null ? null : catalogService.requireUsable(req.catalogId(), tenantId);
        String drugName = firstNonBlank(req.drugName(), catalogItem == null ? null : catalogItem.getName());
        var form = req.form() != null ? req.form() : (catalogItem == null ? null : catalogItem.getForm());
        if (drugName == null || form == null) {
            throw new be.clinitrak.pharmacy.exception.PharmacyException(
                "Nom et forme obligatoires (saisis ou repris d'une entrée du catalogue)",
                org.springframework.http.HttpStatus.BAD_REQUEST);
        }
        drug.setCatalogId(req.catalogId());
        drug.setStudyId(req.studyId());
        drug.setDrugName(drugName);
        drug.setInn(firstNonBlank(req.inn(), catalogItem == null ? null : catalogItem.getInn()));
        drug.setDosage(firstNonBlank(req.dosage(), catalogItem == null ? null : catalogItem.getDosage()));
        drug.setForm(form);
        drug.setManufacturer(firstNonBlank(req.manufacturer(), catalogItem == null ? null : catalogItem.getManufacturer()));
        drug.setBatchNumber(req.batchNumber());
        drug.setExpiryDate(req.expiryDate());
        drug.setStorageConditions(firstNonBlank(req.storageConditions(), catalogItem == null ? null : catalogItem.getStorageConditions()));
        drug.setCategory(req.category());
        drug.setRegulatoryStatus(DrugRegulatoryStatus.PENDING);
        if (req.randomizationCode() != null) {
            drug.setRandomizationCodeEncrypted(encryptionService.encrypt(req.randomizationCode()));
        }
        drug.setTenantId(tenantId);
        drug.setCustomFields(new java.util.HashMap<>(customFields.write(OBJECT_TYPE, null, req.customFields())));
        log.info("Création médicament : {} pour étude {} (tenant: {})", drugName, req.studyId(), tenantId);
        return toResponse(repository.save(drug));
    }

    private static String firstNonBlank(String a, String b) {
        return a != null && !a.isBlank() ? a : (b != null && !b.isBlank() ? b : null);
    }

    /**
     * Supprime logiquement un médicament (soft-delete).
     *
     * @param id       identifiant UUID du médicament
     * @param tenantId identifiant du tenant
     * @throws PharmacyNotFoundException si le médicament n'existe pas
     */
    public void delete(UUID id, String tenantId) {
        InvestigationalDrug drug = repository.findById(id)
            .filter(d -> d.getTenantId().equals(tenantId) && !d.isDeleted())
            .orElseThrow(() -> new PharmacyNotFoundException("Drug", id));
        drug.setDeleted(true);
        repository.save(drug);
        log.info("Soft-delete médicament : {} (tenant: {})", id, tenantId);
    }
}
