package be.clinitrak.billing.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Profil d'export à sauvegarder. Les valeurs admises sont revérifiées côté service (400 sinon) : format {@code csv}|{@code json},
 * granularité {@code LINE}|{@code DOCUMENT}, séparateur de colonnes {@code ;} {@code ,} tabulation {@code |}, décimale {@code .} ou {@code ,}.
 *
 * @param name               nom unique par établissement
 * @param description        description libre
 * @param format             csv ou json
 * @param granularity        LINE (une ligne par ligne de facture) ou DOCUMENT (une par document)
 * @param delimiter          séparateur de colonnes (csv)
 * @param decimalSeparator   séparateur décimal des montants (csv)
 * @param creditNoteNegative montants des notes de crédit en négatif
 * @param columns            colonnes choisies, dans l'ordre d'export
 */
public record ExportProfileRequest(
    @NotBlank @Size(max = 100) String name,
    @Size(max = 500) String description,
    @NotBlank @Size(max = 10) String format,
    @NotBlank @Size(max = 10) String granularity,
    @NotBlank @Size(max = 2) String delimiter,
    @NotBlank @Size(max = 1) String decimalSeparator,
    boolean creditNoteNegative,
    @NotEmpty @Size(max = 40) List<@Valid Column> columns) {

    /**
     * @param code   code de colonne du catalogue
     * @param header en-tête dans le fichier (libellé du catalogue si vide)
     */
    public record Column(@NotBlank @Size(max = 50) String code, @Size(max = 100) String header) {
    }
}
