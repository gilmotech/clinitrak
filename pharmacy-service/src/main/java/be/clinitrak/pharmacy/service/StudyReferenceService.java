package be.clinitrak.pharmacy.service;

import be.clinitrak.pharmacy.domain.entity.StudyReference;
import be.clinitrak.pharmacy.domain.repository.StudyReferenceRepository;
import be.clinitrak.pharmacy.dto.StudyReferenceRequest;
import be.clinitrak.pharmacy.dto.StudyReferenceResponse;
import be.clinitrak.pharmacy.exception.PharmacyException;
import be.clinitrak.pharmacy.exception.PharmacyNotFoundException;
import be.clinitrak.pharmacy.module.ModuleContext;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/**
 * Référentiel d'études local du module Pharmacie.
 *
 * <p>Module CTC absent : les études se créent ici et médicaments/dispensations doivent y référer.
 * Module CTC actif : l'étude appartient au CTC, aucune vérification ni saisie locale.
 */
@Service
@RequiredArgsConstructor
public class StudyReferenceService {

    private final StudyReferenceRepository repository;

    /**
     * Crée une étude (module CTC non souscrit uniquement).
     *
     * @param req      informations
     * @param tenantId tenant courant
     * @return l'étude avec son identifiant généré
     * @throws PharmacyException 409 si le module CTC est actif
     */
    @Transactional
    public StudyReferenceResponse create(StudyReferenceRequest req, String tenantId) {
        if (ModuleContext.isActive(ModuleContext.CTC)) {
            throw new PharmacyException("Le module CTC est actif : les études se créent dans le CTC", HttpStatus.CONFLICT);
        }
        StudyReference ref = new StudyReference();
        ref.setTenantId(tenantId);
        ref.setStudyId(UUID.randomUUID().toString());
        apply(ref, req);
        return toResponse(repository.save(ref));
    }

    /**
     * Met à jour une étude.
     *
     * @param studyId  identifiant de l'étude
     * @param req      nouvelles valeurs
     * @param tenantId tenant courant
     * @return l'étude mise à jour
     */
    @Transactional
    public StudyReferenceResponse update(String studyId, StudyReferenceRequest req, String tenantId) {
        StudyReference ref = repository.findByTenantIdAndStudyIdAndDeletedFalse(tenantId, studyId)
            .orElseThrow(() -> new PharmacyNotFoundException("Étude introuvable : " + studyId));
        apply(ref, req);
        return toResponse(repository.save(ref));
    }

    /**
     * @param studyId  identifiant de l'étude
     * @param tenantId tenant courant
     * @return l'étude
     */
    @Transactional(readOnly = true)
    public StudyReferenceResponse get(String studyId, String tenantId) {
        return repository.findByTenantIdAndStudyIdAndDeletedFalse(tenantId, studyId)
            .map(this::toResponse)
            .orElseThrow(() -> new PharmacyNotFoundException("Étude introuvable : " + studyId));
    }

    /**
     * @param tenantId tenant courant
     * @return études du tenant triées par titre
     */
    @Transactional(readOnly = true)
    public List<StudyReferenceResponse> list(String tenantId) {
        return repository.findByTenantIdAndDeletedFalseOrderByTitleAsc(tenantId).stream()
            .map(this::toResponse).toList();
    }

    /**
     * Vérifie qu'une étude est utilisable : sans objet si le module CTC est actif, sinon elle doit exister
     * dans le référentiel local.
     *
     * @param studyId  identifiant de l'étude
     * @param tenantId tenant courant
     * @throws PharmacyNotFoundException si le module CTC est absent et l'étude inconnue
     */
    @Transactional(readOnly = true)
    public void requireKnownStudy(String studyId, String tenantId) {
        if (ModuleContext.isActive(ModuleContext.CTC)) {
            return;
        }
        if (repository.findByTenantIdAndStudyIdAndDeletedFalse(tenantId, studyId).isEmpty()) {
            throw new PharmacyNotFoundException("Étude introuvable : " + studyId
                + " — créez-la d'abord (POST /api/v1/pharmacy/studies)");
        }
    }

    private static void apply(StudyReference ref, StudyReferenceRequest req) {
        ref.setTitle(req.title());
        ref.setStudyNumber(req.studyNumber());
        ref.setAcronym(req.acronym());
        ref.setPrincipalInvestigator(req.principalInvestigator());
        ref.setSponsor(req.sponsor());
    }

    private StudyReferenceResponse toResponse(StudyReference r) {
        return new StudyReferenceResponse(r.getStudyId(), r.getStudyNumber(), r.getTitle(), r.getAcronym(),
            r.getPrincipalInvestigator(), r.getSponsor());
    }
}
