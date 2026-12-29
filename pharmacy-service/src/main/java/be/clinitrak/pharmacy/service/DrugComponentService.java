package be.clinitrak.pharmacy.service;

import be.clinitrak.pharmacy.domain.entity.CatalogItem;
import be.clinitrak.pharmacy.domain.entity.DrugComponent;
import be.clinitrak.pharmacy.domain.entity.InvestigationalDrug;
import be.clinitrak.pharmacy.domain.repository.DrugComponentRepository;
import be.clinitrak.pharmacy.domain.repository.InvestigationalDrugRepository;
import be.clinitrak.pharmacy.dto.CatalogItemResponse;
import be.clinitrak.pharmacy.dto.DrugComponentRequest;
import be.clinitrak.pharmacy.dto.DrugComponentResponse;
import be.clinitrak.pharmacy.exception.PharmacyException;
import be.clinitrak.pharmacy.exception.PharmacyNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/**
 * Composition d'une préparation : un médicament d'étude composé d'entrées du catalogue
 * (ex : NaCl 0,9 % comme diluant) et/ou d'autres médicaments d'étude.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class DrugComponentService {

    private final DrugComponentRepository componentRepository;
    private final InvestigationalDrugRepository drugRepository;
    private final CatalogService catalogService;
    private final be.clinitrak.pharmacy.domain.repository.CatalogItemRepository catalogRepository;

    /**
     * Liste les composants d'une préparation.
     *
     * @param drugId   préparation
     * @param tenantId tenant courant
     * @return composants
     */
    @Transactional(readOnly = true)
    public List<DrugComponentResponse> list(UUID drugId, String tenantId) {
        drug(drugId, tenantId);
        return componentRepository.findByDrugIdAndTenantIdAndDeletedFalse(drugId, tenantId).stream()
            .map(c -> toResponse(c, tenantId)).toList();
    }

    /**
     * Ajoute un composant (entrée du catalogue active, ou autre médicament de la même étude).
     *
     * @param drugId   préparation
     * @param request  composant
     * @param tenantId tenant courant
     * @return composant ajouté
     * @throws PharmacyException 400 si ni ou les deux sources sont fournies, ou étude différente ;
     *                           409 si le composant est déjà présent ou la source désactivée
     */
    public DrugComponentResponse add(UUID drugId, DrugComponentRequest request, String tenantId) {
        InvestigationalDrug preparation = drug(drugId, tenantId);
        if ((request.catalogId() == null) == (request.sourceDrugId() == null)) {
            throw new PharmacyException("Fournir exactement un de catalogId ou sourceDrugId", HttpStatus.BAD_REQUEST);
        }
        if (request.catalogId() != null) {
            catalogService.requireUsable(request.catalogId(), tenantId);
        } else {
            if (request.sourceDrugId().equals(drugId)) {
                throw new PharmacyException("Une préparation ne peut pas se contenir elle-même", HttpStatus.BAD_REQUEST);
            }
            InvestigationalDrug source = drug(request.sourceDrugId(), tenantId);
            if (!source.getStudyId().equals(preparation.getStudyId())) {
                throw new PharmacyException("Le médicament composant n'appartient pas à la même étude", HttpStatus.BAD_REQUEST);
            }
        }
        boolean already = componentRepository.findByDrugIdAndTenantIdAndDeletedFalse(drugId, tenantId).stream()
            .anyMatch(c -> request.catalogId() != null
                ? request.catalogId().equals(c.getCatalogId())
                : request.sourceDrugId().equals(c.getSourceDrugId()));
        if (already) {
            throw new PharmacyException("Ce composant fait déjà partie de la préparation", HttpStatus.CONFLICT);
        }
        DrugComponent c = new DrugComponent();
        c.setTenantId(tenantId);
        c.setDrugId(drugId);
        c.setCatalogId(request.catalogId());
        c.setSourceDrugId(request.sourceDrugId());
        c.setRole(request.role());
        c.setQuantity(request.quantity());
        c.setUnit(request.unit());
        c.setNotes(request.notes());
        return toResponse(componentRepository.save(c), tenantId);
    }

    /**
     * Retire un composant d'une préparation.
     *
     * @param drugId      préparation
     * @param componentId composant
     * @param tenantId    tenant courant
     */
    public void remove(UUID drugId, UUID componentId, String tenantId) {
        drug(drugId, tenantId);
        DrugComponent c = componentRepository.findByIdAndDrugIdAndTenantIdAndDeletedFalse(componentId, drugId, tenantId)
            .orElseThrow(() -> new PharmacyNotFoundException("DrugComponent", componentId));
        c.setDeleted(true);
        componentRepository.save(c);
    }

    private InvestigationalDrug drug(UUID id, String tenantId) {
        return drugRepository.findById(id)
            .filter(d -> tenantId.equals(d.getTenantId()) && !d.isDeleted())
            .orElseThrow(() -> new PharmacyNotFoundException("Drug", id));
    }

    private DrugComponentResponse toResponse(DrugComponent c, String tenantId) {
        CatalogItem item = c.getCatalogId() == null ? null
            : catalogRepository.findById(c.getCatalogId()).orElse(null);
        String sourceName = c.getSourceDrugId() == null ? null
            : drugRepository.findById(c.getSourceDrugId()).map(InvestigationalDrug::getDrugName).orElse(null);
        return new DrugComponentResponse(c.getId(), item == null ? null : CatalogItemResponse.from(item),
            c.getSourceDrugId(), sourceName, c.getRole(), c.getQuantity(), c.getUnit(), c.getNotes());
    }
}
