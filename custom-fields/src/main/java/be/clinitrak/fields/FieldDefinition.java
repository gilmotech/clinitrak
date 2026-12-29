package be.clinitrak.fields;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Définition d'un champ pour un tenant et un type d'objet.
 *
 * <p>Un champ <b>système</b> décrit une colonne native de l'objet (titre d'une étude, etc.) : il n'est jamais
 * supprimé ni retypé, seuls son libellé, son aide et son ordre se règlent ; sa valeur reste dans la colonne native.
 * Les autres champs stockent leur valeur dans la colonne JSONB {@code custom_fields} de l'objet.
 *
 * @param id           identifiant
 * @param tenantId     tenant propriétaire
 * @param objectType   type d'objet (ex. {@code STUDY})
 * @param fieldKey     clé stable (minuscules, chiffres, souligné)
 * @param label        libellé affiché
 * @param helpText     aide facultative
 * @param type         type de donnée
 * @param required     valeur obligatoire (champs non système)
 * @param choices      choix (SELECT / MULTI_SELECT)
 * @param rules        contraintes de validation
 * @param displayOrder ordre d'affichage
 * @param systemField  champ natif non supprimable
 * @param active       false = masqué, valeurs conservées mais ni lues ni écrites
 * @param readRoles    rôles autorisés en lecture (vide = tous)
 * @param writeRoles   rôles autorisés en écriture (vide = tous ceux qui peuvent modifier l'objet)
 * @param sensitive    donnée personnelle sensible (RGPD) : à traiter avec précaution (export, journalisation)
 * @param printable    peut figurer sur les documents imprimés (PDF) et les e-mails ; jamais pour un champ {@code sensitive}
 * @param version      numéro de version de la définition, incrémenté à chaque modification
 * @param updatedAt    date de dernière modification
 */
public record FieldDefinition(
    UUID id, String tenantId, String objectType, String fieldKey, String label, String helpText,
    FieldType type, boolean required, List<String> choices, FieldRules rules, int displayOrder,
    boolean systemField, boolean active, Set<String> readRoles, Set<String> writeRoles, boolean sensitive,
    boolean printable, int version, Instant updatedAt
) {

    /** Constructeur sans le drapeau {@code printable} (faux) : compatibilité avec les appelants antérieurs. */
    public FieldDefinition(UUID id, String tenantId, String objectType, String fieldKey, String label, String helpText,
                           FieldType type, boolean required, List<String> choices, FieldRules rules, int displayOrder,
                           boolean systemField, boolean active, Set<String> readRoles, Set<String> writeRoles,
                           boolean sensitive, int version, Instant updatedAt) {
        this(id, tenantId, objectType, fieldKey, label, helpText, type, required, choices, rules, displayOrder,
            systemField, active, readRoles, writeRoles, sensitive, false, version, updatedAt);
    }
}
