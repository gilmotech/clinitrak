package be.clinitrak.exchange.dto;

import be.clinitrak.exchange.domain.enums.ExchangeRequestType;
import be.clinitrak.exchange.domain.enums.ExchangeStatus;
import be.clinitrak.exchange.domain.enums.TargetModule;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * DTO de représentation complète d'une demande d'échange.
 *
 * @param id                 UUID de la demande
 * @param externalUserId     UUID de l'utilisateur externe
 * @param externalUserName   nom complet de l'utilisateur externe
 * @param targetModule       module cible
 * @param targetModuleLabel  libellé du module cible
 * @param requestType        type de demande
 * @param requestTypeLabel   libellé du type de demande
 * @param title              titre de la demande
 * @param description        description détaillée
 * @param submissionDate     date de soumission formelle
 * @param status             statut courant
 * @param statusLabel        libellé du statut
 * @param internalStudyId    identifiant de l'étude interne (après acceptation)
 * @param documents          liste des documents attachés
 * @param createdAt          date de création
 * @param customFields       valeurs des champs configurables lisibles par l'appelant (filtrées par rôle ; jamais les champs sensibles pour un externe)
 * @param assignedTo         utilisateur interne propriétaire de la demande (null pour un appelant externe et tant que la demande n'est pas attribuée)
 * @param assignedToName     nom affichable du propriétaire, visible aussi du demandeur externe (jamais l'e-mail interne)
 * @param assignedBy         utilisateur interne qui a attribué la demande (null pour un appelant externe)
 * @param assignedByName     nom affichable de l'auteur de l'attribution (null pour un appelant externe)
 * @param latestOpinionVerdict sens du dernier avis du comité (null pour un appelant externe ou sans avis)
 * @param opinionsCount      nombre d'avis du comité (0 pour un appelant externe : voir {@code committeeOpinionReceived})
 * @param committeeOpinionReceived vrai si le comité a rendu au moins un avis ; seul indicateur visible du demandeur externe (jamais le texte ni le sens)
 * @param destination        code de la destination choisie par le demandeur (CTC, ETHICS_COMMITTEE, ...), immuable après la soumission
 * @param destinationLabel   libellé de cette destination
 * @param canProcess         vue interne : l'appelant peut prendre en charge, changer le statut et lier à une étude (faux en vue externe)
 * @param canOpine           vue interne : l'appelant peut rendre un avis officiel (faux en vue externe)
 * @param canAssign          vue interne : l'appelant peut (ré)attribuer la demande (faux en vue externe)
 */
public record ExchangeRequestResponse(
    UUID id,
    UUID externalUserId,
    String externalUserName,
    TargetModule targetModule,
    String targetModuleLabel,
    ExchangeRequestType requestType,
    String requestTypeLabel,
    String title,
    String description,
    LocalDateTime submissionDate,
    ExchangeStatus status,
    String statusLabel,
    String internalStudyId,
    List<ExchangeDocumentResponse> documents,
    LocalDateTime createdAt,
    Map<String, Object> customFields,
    UUID assignedTo,
    String assignedToName,
    UUID assignedBy,
    String assignedByName,
    be.clinitrak.exchange.domain.enums.OpinionVerdict latestOpinionVerdict,
    long opinionsCount,
    boolean committeeOpinionReceived,
    String destination,
    String destinationLabel,
    boolean canProcess,
    boolean canOpine,
    boolean canAssign
) {
    /**
     * @param process  droit de traitement de l'appelant
     * @param opine    droit de rendre un avis
     * @param assign   droit d'attribution
     * @return copie portant les droits calculés pour l'appelant
     */
    public ExchangeRequestResponse withPermissions(boolean process, boolean opine, boolean assign) {
        return new ExchangeRequestResponse(id, externalUserId, externalUserName, targetModule, targetModuleLabel, requestType,
            requestTypeLabel, title, description, submissionDate, status, statusLabel, internalStudyId, documents, createdAt,
            customFields, assignedTo, assignedToName, assignedBy, assignedByName, latestOpinionVerdict, opinionsCount,
            committeeOpinionReceived, destination, destinationLabel, process, opine, assign);
    }
}
