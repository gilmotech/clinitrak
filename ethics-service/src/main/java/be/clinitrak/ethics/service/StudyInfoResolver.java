package be.clinitrak.ethics.service;

import be.clinitrak.ethics.client.StudyServiceClient;
import be.clinitrak.ethics.client.dto.StudyBasicInfo;
import be.clinitrak.ethics.dto.ManualStudyInfo;
import be.clinitrak.ethics.exception.EthicsException;
import be.clinitrak.ethics.module.ModuleContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.UUID;

/**
 * Fournit les informations d'une étude au module Éthique, avec ou sans module CTC.
 *
 * <ul>
 *   <li><b>Mode intégré</b> (module {@code CTC} actif pour le tenant) : lecture dans study-service ;
 *       si l'appel échoue et que des informations manuelles sont fournies, elles servent de repli.</li>
 *   <li><b>Mode autonome</b> (CTC non souscrit) : aucun appel inter-service ; référentiel local
 *       ({@link StudyReferenceService}), à défaut les informations saisies à la main.</li>
 * </ul>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class StudyInfoResolver {

    private final StudyServiceClient studyServiceClient;
    private final StudyReferenceService studyReferenceService;

    /**
     * Résout les informations de l'étude.
     *
     * <p>Intégré : study-service (copie locale mise à jour), puis en cas de panne la copie locale ou la saisie
     * manuelle. Autonome : référentiel local, puis saisie manuelle.
     *
     * @param studyId identifiant de l'étude
     * @param manual  informations saisies à la main (peut être null)
     * @return informations de l'étude
     * @throws EthicsException si aucune source n'est disponible
     */
    public StudyBasicInfo resolve(UUID studyId, ManualStudyInfo manual) {
        if (ModuleContext.isActive(ModuleContext.CTC)) {
            try {
                StudyBasicInfo remote = studyServiceClient.getStudy(studyId);
                try {
                    studyReferenceService.syncFromCtc(remote);
                } catch (Exception e) {
                    log.warn("Copie locale de l'étude {} non mise à jour : {}", studyId, e.getMessage());
                }
                return remote;
            } catch (Exception e) {
                var local = studyReferenceService.findInfo(studyId);
                if (local.isPresent()) {
                    log.warn("study-service injoignable pour l'étude {} ({}), copie locale utilisée",
                        studyId, e.getMessage());
                    return local.get();
                }
                if (manual == null) {
                    log.error("Impossible de charger l'étude {} : {}", studyId, e.getMessage());
                    throw new EthicsException("Impossible d'accéder aux données de l'étude : " + e.getMessage());
                }
                log.warn("study-service injoignable pour l'étude {} ({}), repli sur la saisie manuelle",
                    studyId, e.getMessage());
            }
        } else {
            var local = studyReferenceService.findInfo(studyId);
            if (local.isPresent()) {
                return local.get();
            }
            if (manual == null) {
                throw new EthicsException("Le module CTC n'est pas souscrit et l'étude " + studyId
                    + " est inconnue : créez-la (POST /api/v1/ethics/studies) ou renseignez studyInfo");
            }
        }
        return new StudyBasicInfo(studyId, manual.studyNumber(), manual.title(), manual.acronym(),
            manual.principalInvestigator(), manual.sponsor(), null);
    }
}
