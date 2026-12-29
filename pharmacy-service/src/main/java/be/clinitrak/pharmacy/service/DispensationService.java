package be.clinitrak.pharmacy.service;

import be.clinitrak.pharmacy.domain.entity.Dispensation;
import be.clinitrak.pharmacy.domain.entity.DrugStock;
import be.clinitrak.pharmacy.domain.enums.StockStatus;
import be.clinitrak.pharmacy.domain.repository.DispensationRepository;
import be.clinitrak.pharmacy.domain.repository.DrugStockRepository;
import be.clinitrak.pharmacy.domain.repository.InvestigationalDrugRepository;
import be.clinitrak.pharmacy.dto.DispensationCreateRequest;
import be.clinitrak.pharmacy.dto.DispensationResponse;
import be.clinitrak.pharmacy.domain.entity.InvestigationalDrug;
import be.clinitrak.pharmacy.exception.PharmacyException;
import be.clinitrak.pharmacy.exception.PharmacyNotFoundException;
import org.springframework.http.HttpStatus;
import be.clinitrak.pharmacy.mapper.PharmacyMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;

/**
 * Service métier pour la gestion des dispensations de médicaments.
 *
 * <p>Lors de la création d'une dispensation, le stock AVAILABLE du médicament
 * est automatiquement décrémenté. Si la quantité atteint 0, le statut du stock
 * passe à {@link StockStatus#DISPENSED}.
 */
@Slf4j
@Service
@Transactional
@RequiredArgsConstructor
public class DispensationService {

    private final DispensationRepository dispensationRepo;
    private final DrugStockRepository stockRepo;
    private final InvestigationalDrugRepository drugRepo;
    private final PharmacyMapper mapper;
    private final StudyReferenceService studyReferenceService;

    /**
     * Retourne toutes les dispensations non supprimées du tenant.
     *
     * @param tenantId identifiant du tenant
     * @return liste des dispensations actives
     */
    @Transactional(readOnly = true)
    public List<DispensationResponse> getAll(String tenantId) {
        return dispensationRepo.findByTenantIdAndDeletedFalse(tenantId)
            .stream()
            .map(mapper::toResponse)
            .toList();
    }

    /**
     * Retourne l'historique de dispensation d'un patient.
     *
     * @param patientCode code anonymisé du patient
     * @param tenantId    identifiant du tenant
     * @return liste des dispensations du patient
     */
    @Transactional(readOnly = true)
    public List<DispensationResponse> getByPatientCode(String patientCode, String tenantId) {
        return dispensationRepo.findByPatientCodeAndTenantIdAndDeletedFalse(patientCode, tenantId)
            .stream()
            .map(mapper::toResponse)
            .toList();
    }

    /**
     * Crée une dispensation et décrémente le stock disponible correspondant.
     *
     * <p>Consomme les lots AVAILABLE non périmés par date de péremption croissante (FEFO) ; un lot vidé passe
     * à DISPENSED. La dispensation est refusée (409) si le total disponible est inférieur à la quantité.
     *
     * @param req      données de la dispensation
     * @param tenantId identifiant du tenant
     * @return DTO de la dispensation créée
     * @throws PharmacyNotFoundException si le médicament n'existe pas
     * @throws PharmacyException 400 si le médicament n'est pas de l'étude, 409 si le stock non périmé est insuffisant
     */
    public DispensationResponse create(DispensationCreateRequest req, String tenantId) {
        studyReferenceService.requireKnownStudy(req.studyId(), tenantId);
        // Vérification que le médicament existe et appartient à l'étude demandée
        InvestigationalDrug drug = drugRepo.findById(req.drugId())
            .filter(d -> d.getTenantId().equals(tenantId) && !d.isDeleted())
            .orElseThrow(() -> new PharmacyNotFoundException("Drug not found: " + req.drugId()));
        if (drug.getStudyId() != null && !drug.getStudyId().equals(req.studyId())) {
            throw new PharmacyException("Le médicament n'appartient pas à l'étude " + req.studyId(),
                HttpStatus.BAD_REQUEST);
        }

        // Lots disponibles non périmés, du plus proche de la péremption au plus lointain (FEFO)
        LocalDate today = LocalDate.now();
        List<DrugStock> lots = stockRepo.findByTenantIdAndStatusAndDeletedFalse(tenantId, StockStatus.AVAILABLE)
            .stream()
            .filter(s -> s.getDrug().getId().equals(req.drugId()))
            .filter(s -> s.getExpiryDate() == null || !s.getExpiryDate().isBefore(today))
            .sorted(Comparator.comparing(DrugStock::getExpiryDate, Comparator.nullsLast(Comparator.naturalOrder())))
            .toList();
        int available = lots.stream().mapToInt(DrugStock::getQuantity).sum();
        if (available < req.quantity()) {
            throw new PharmacyException("Stock insuffisant : " + available + " disponible(s) non périmé(s), "
                + req.quantity() + " demandé(s)", HttpStatus.CONFLICT);
        }

        // Décrémentation lot par lot
        int remaining = req.quantity();
        for (DrugStock lot : lots) {
            if (remaining == 0) {
                break;
            }
            int taken = Math.min(remaining, lot.getQuantity());
            lot.setQuantity(lot.getQuantity() - taken);
            if (lot.getQuantity() == 0) {
                lot.setStatus(StockStatus.DISPENSED);
            }
            stockRepo.save(lot);
            remaining -= taken;
            log.info("Décrémentation stock {} : -{} unités (tenant: {})", lot.getId(), taken, tenantId);
        }

        // Création de la dispensation
        Dispensation d = new Dispensation();
        d.setDrug(drug);
        d.setStudyId(req.studyId());
        d.setPatientCode(req.patientCode());
        d.setDispensationDate(req.dispensationDate() != null ? req.dispensationDate() : LocalDate.now());
        d.setPharmacistId(req.pharmacistId());
        d.setPrescriberId(req.prescriberId());
        d.setQuantity(req.quantity());
        d.setPrescription(req.prescription());
        d.setVisitNumber(req.visitNumber());
        d.setNotes(req.notes());
        d.setTenantId(tenantId);

        log.info("Dispensation créée pour patient {} (étude: {}, tenant: {})",
            req.patientCode(), req.studyId(), tenantId);
        return mapper.toResponse(dispensationRepo.save(d));
    }
}
