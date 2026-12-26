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
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Référentiel d'études local du module Éthique.
 *
 * <p>Module CTC absent : les études se créent ici (saisie manuelle) et toute référence à une étude doit
 * exister dans ce référentiel. Module CTC actif : study-service fait foi, ce référentiel n'en garde
 * qu'une copie (mise à jour à chaque lecture) et la saisie manuelle est refusée.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class StudyReferenceService {

    private final StudyReferenceRepository repository;

    /**
     * Crée une étude manuelle (module CTC non souscrit uniquement).
     *
     * @param info informations saisies
     * @return étude créée avec son identifiant généré
     * @throws EthicsException si le module CTC est actif (l'étude se crée dans le CTC)
     */
    @Transactional
    public StudyReferenceResponse create(ManualStudyInfo info) {
        if (ModuleContext.isActive(ModuleContext.CTC)) {
            throw new EthicsException("Le module CTC est actif : les études se créent dans le CTC");
        }
        StudyReference ref = new StudyReference();
        ref.setTenantId(tenantId());
        ref.setStudyId(UUID.randomUUID());
        ref.setSource(StudyReference.Source.MANUAL);
        apply(ref, info);
        return toResponse(repository.save(ref));
    }

    /**
     * Met à jour une étude manuelle.
     *
     * @param studyId identifiant de l'étude
     * @param info    nouvelles valeurs
     * @return étude mise à jour
     * @throws EthicsNotFoundException si l'étude est inconnue
     * @throws EthicsException         si l'étude provient du CTC (lecture seule)
     */
    @Transactional
    public StudyReferenceResponse update(UUID studyId, ManualStudyInfo info) {
        StudyReference ref = find(studyId).orElseThrow(() -> notFound(studyId));
        if (ref.getSource() == StudyReference.Source.CTC) {
            throw new EthicsException("Étude issue du CTC : modification impossible ici");
        }
        apply(ref, info);
        return toResponse(repository.save(ref));
    }

    /**
     * @param studyId identifiant de l'étude
     * @return l'étude
     * @throws EthicsNotFoundException si inconnue
     */
    @Transactional(readOnly = true)
    public StudyReferenceResponse get(UUID studyId) {
        return toResponse(find(studyId).orElseThrow(() -> notFound(studyId)));
    }

    /** @return études du tenant courant triées par titre */
    @Transactional(readOnly = true)
    public List<StudyReferenceResponse> list() {
        return repository.findByTenantIdAndDeletedFalseOrderByTitleAsc(tenantId()).stream()
            .map(this::toResponse).toList();
    }

    /**
     * Recherche locale.
     *
     * @param studyId identifiant de l'étude
     * @return l'étude convertie, si elle est connue
     */
    @Transactional(readOnly = true)
    public Optional<StudyBasicInfo> findInfo(UUID studyId) {
        return find(studyId).map(r -> new StudyBasicInfo(r.getStudyId(), r.getStudyNumber(), r.getTitle(),
            r.getAcronym(), r.getPrincipalInvestigator(), r.getSponsor(), null));
    }

    /**
     * Enregistre ou met à jour la copie locale d'une étude lue dans study-service.
     *
     * <p>Transaction séparée : un échec de copie ne doit pas annuler l'opération appelante.
     *
     * @param info étude lue dans le CTC
     */
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
    public void syncFromCtc(StudyBasicInfo info) {
        if (info == null || info.id() == null || info.title() == null) {
            return;
        }
        StudyReference ref = find(info.id()).orElseGet(() -> {
            StudyReference r = new StudyReference();
            r.setTenantId(tenantId());
            r.setStudyId(info.id());
            return r;
        });
        ref.setSource(StudyReference.Source.CTC);
        ref.setStudyNumber(info.studyNumber());
        ref.setTitle(info.title());
        ref.setAcronym(info.acronym());
        ref.setPrincipalInvestigator(info.principalInvestigator());
        ref.setSponsor(info.sponsor());
        repository.save(ref);
    }

    /**
     * Vérifie qu'une étude est utilisable. Module CTC actif : study-service en est propriétaire, aucune
     * vérification locale. Sinon l'étude doit exister dans le référentiel local.
     *
     * @param studyId identifiant de l'étude
     * @throws EthicsNotFoundException si le module CTC est absent et l'étude inconnue
     */
    @Transactional(readOnly = true)
    public void requireKnownStudy(UUID studyId) {
        if (ModuleContext.isActive(ModuleContext.CTC)) {
            return;
        }
        if (find(studyId).isEmpty()) {
            throw new EthicsNotFoundException("Étude introuvable : " + studyId
                + " — créez-la d'abord (POST /api/v1/ethics/studies)");
        }
    }

    private Optional<StudyReference> find(UUID studyId) {
        return repository.findByTenantIdAndStudyIdAndDeletedFalse(tenantId(), studyId);
    }

    private static EthicsNotFoundException notFound(UUID studyId) {
        return new EthicsNotFoundException("Étude introuvable : " + studyId);
    }

    private static void apply(StudyReference ref, ManualStudyInfo info) {
        ref.setTitle(info.title());
        ref.setStudyNumber(info.studyNumber());
        ref.setAcronym(info.acronym());
        ref.setPrincipalInvestigator(info.principalInvestigator());
        ref.setSponsor(info.sponsor());
    }

    private StudyReferenceResponse toResponse(StudyReference r) {
        return new StudyReferenceResponse(r.getStudyId(), r.getStudyNumber(), r.getTitle(), r.getAcronym(),
            r.getPrincipalInvestigator(), r.getSponsor(), r.getSource().name());
    }

    private UUID tenantId() {
        String t = TenantContext.getTenantId();
        if (t == null || t.isBlank()) {
            throw new EthicsException("Tenant non résolu — vérifiez le header X-Tenant-ID ou le token JWT");
        }
        return UUID.fromString(t);
    }
}
