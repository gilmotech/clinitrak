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
    String assignedToName
) {}
