package be.clinitrak.pharmacy.dto;

import be.clinitrak.pharmacy.domain.enums.ComponentRole;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Ajoute un composant à une préparation : exactement un de {@code catalogId} ou {@code sourceDrugId}.
 *
 * @param catalogId    entrée du catalogue (ex : NaCl 0,9 %)
 * @param sourceDrugId médicament d'étude utilisé comme composant
 * @param role         rôle dans la préparation (obligatoire)
 * @param quantity     quantité (optionnelle, positive)
 * @param unit         unité de la quantité
 * @param notes        remarques
 */
public record DrugComponentRequest(UUID catalogId, UUID sourceDrugId, @NotNull ComponentRole role,
                                   @Positive BigDecimal quantity, String unit, String notes) {}
