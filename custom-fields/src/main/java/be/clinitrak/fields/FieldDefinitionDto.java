package be.clinitrak.fields;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.Set;
import java.util.UUID;

/** DTO d'API des définitions de champs. */
public final class FieldDefinitionDto {

    private FieldDefinitionDto() {
    }

    /**
     * Création d'un champ.
     *
     * @param objectType   type d'objet
     * @param fieldKey     clé stable
     * @param label        libellé
     * @param helpText     aide
     * @param type         type de donnée
     * @param required     obligatoire
     * @param choices      choix (SELECT / MULTI_SELECT)
     * @param rules        contraintes
     * @param displayOrder ordre
     * @param readRoles    rôles de lecture (vide = tous)
     * @param writeRoles   rôles d'écriture (vide = tous)
     * @param sensitive    donnée sensible (RGPD)
     * @param printable    peut figurer sur le PDF de facture et les e-mails (refusé si {@code sensitive})
     */
    public record Create(@NotBlank String objectType, @NotBlank @Size(max = 50) String fieldKey,
                         @NotBlank @Size(max = 150) String label, @Size(max = 500) String helpText,
                         FieldType type, boolean required, List<String> choices, FieldRules rules, int displayOrder,
                         Set<String> readRoles, Set<String> writeRoles, boolean sensitive, boolean printable) {
    }

    /**
     * Modification d'un champ (clé, type et type d'objet immuables).
     *
     * @param label        libellé
     * @param helpText     aide
     * @param required     obligatoire
     * @param choices      choix
     * @param rules        contraintes
     * @param displayOrder ordre
     * @param active       actif
     * @param readRoles    rôles de lecture
     * @param writeRoles   rôles d'écriture
     * @param sensitive    donnée sensible
     * @param printable    imprimable (refusé si {@code sensitive})
     */
    public record Update(@NotBlank @Size(max = 150) String label, @Size(max = 500) String helpText, boolean required,
                         List<String> choices, FieldRules rules, int displayOrder, boolean active,
                         Set<String> readRoles, Set<String> writeRoles, boolean sensitive, boolean printable) {
    }

    /** Représentation d'un champ. */
    public record View(UUID id, String objectType, String fieldKey, String label, String helpText, FieldType type,
                       boolean required, List<String> choices, FieldRules rules, int displayOrder, boolean systemField,
                       boolean active, Set<String> readRoles, Set<String> writeRoles, boolean sensitive, boolean printable,
                       int version) {

        /** @return la vue d'une définition */
        public static View of(FieldDefinition d) {
            return new View(d.id(), d.objectType(), d.fieldKey(), d.label(), d.helpText(), d.type(), d.required(),
                d.choices(), d.rules(), d.displayOrder(), d.systemField(), d.active(), d.readRoles(), d.writeRoles(),
                d.sensitive(), d.printable(), d.version());
        }
    }
}
