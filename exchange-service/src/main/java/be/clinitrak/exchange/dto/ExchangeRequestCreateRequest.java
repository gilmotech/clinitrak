package be.clinitrak.exchange.dto;

import be.clinitrak.exchange.domain.enums.ExchangeDestination;
import be.clinitrak.exchange.domain.enums.ExchangeRequestType;
import be.clinitrak.exchange.domain.enums.TargetModule;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.Map;

/**
 * DTO de création d'une demande d'échange.
 *
 * @param targetModule  module cible (CE ou CTC)
 * @param requestType   type de demande
 * @param title         titre court de la demande
 * @param description   description détaillée (facultatif)
 * @param destination   destination : {@code CTC} ou {@code ETHICS_COMMITTEE} (comité d'éthique) ; absente = {@code CTC}
 * @param customFields  valeurs des champs configurables (clé du champ → valeur), facultatif ; seuls les champs que
 *                      l'administrateur a explicitement ouverts à l'écriture pour le rôle externe de l'appelant sont acceptés
 */
public record ExchangeRequestCreateRequest(
    @NotNull TargetModule targetModule,
    @NotNull ExchangeRequestType requestType,
    @NotBlank String title,
    String description,
    Map<String, Object> customFields,
    ExchangeDestination destination
) {

    /**
     * Création avec champs configurables, destination par défaut (CTC).
     *
     * @param targetModule module cible
     * @param requestType  type de demande
     * @param title        titre
     * @param description  description
     * @param customFields valeurs des champs configurables
     */
    public ExchangeRequestCreateRequest(TargetModule targetModule, ExchangeRequestType requestType, String title,
                                        String description, Map<String, Object> customFields) {
        this(targetModule, requestType, title, description, customFields, null);
    }

    /**
     * Création sans champ configurable.
     *
     * @param targetModule module cible
     * @param requestType  type de demande
     * @param title        titre
     * @param description  description
     */
    public ExchangeRequestCreateRequest(TargetModule targetModule, ExchangeRequestType requestType, String title,
                                        String description) {
        this(targetModule, requestType, title, description, null);
    }
}
