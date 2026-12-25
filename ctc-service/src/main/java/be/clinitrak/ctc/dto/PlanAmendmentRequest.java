package be.clinitrak.ctc.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Avenant au plan de facturation d'un contrat actif. Le plan complet est renvoyé : les échéances déjà facturées doivent y figurer
 * avec leur rang ({@code position}), leur date et leur montant inchangés (seul le libellé peut changer) ; les autres peuvent être
 * modifiées, supprimées, ou ajoutées (sans rang). Le montant du contrat peut changer (avenant financier) : la somme de toutes les
 * échéances doit égaler le montant résultant.
 *
 * @param contractAmount nouveau montant HT du contrat ; absent = montant inchangé
 * @param customerName   client à facturer (s'applique aux échéances à venir)
 * @param customerVat    n° de TVA
 * @param customerAddress adresse
 * @param vatRate        taux de TVA des échéances à venir
 * @param reason         motif de l'avenant (journalisé)
 * @param installments   plan complet
 */
public record PlanAmendmentRequest(
    @DecimalMin("0.01") @DecimalMax("999999999999") BigDecimal contractAmount,
    @NotBlank @Size(max = 255) String customerName,
    @Size(max = 30) String customerVat,
    @Size(max = 500) String customerAddress,
    @NotNull @DecimalMin("0.00") @DecimalMax("100.00") BigDecimal vatRate,
    @NotBlank @Size(max = 500) String reason,
    @NotEmpty @Size(max = 120) List<@Valid Installment> installments) {

    /**
     * @param position rang existant (échéance conservée ou déjà facturée) ; absent pour une nouvelle échéance
     * @param label    libellé
     * @param dueDate  date d'échéance
     * @param amount   montant HT
     */
    public record Installment(
        @Min(1) Integer position,
        @Size(max = 255) String label,
        @NotNull LocalDate dueDate,
        @NotNull @DecimalMin("0.01") @DecimalMax("999999999999") BigDecimal amount) {
    }
}
