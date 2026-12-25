package be.clinitrak.fields;

import org.springframework.http.HttpStatus;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Gestion des définitions de champs d'un tenant : création, modification, désactivation, amorçage des champs système.
 *
 * <p>Règles : la clé et le type sont immuables ; un champ système n'est jamais supprimé ni rendu optionnel/obligatoire,
 * seuls libellé, aide et ordre se règlent ; « supprimer » désactive (les valeurs stockées sont conservées) ; chaque
 * modification incrémente {@code version}.
 */
public class FieldDefinitionService {

    private static final Pattern KEY = Pattern.compile("^[a-z][a-z0-9_]{1,49}$");
    private static final int MAX_CHOICES = 100;

    /** Nombre maximal de champs configurables actifs (hors champs système) par tenant et type d'objet. */
    public static final int MAX_ACTIVE_FIELDS = 100;

    /** Longueur maximale du libellé d'un champ (colonne {@code label}). */
    public static final int MAX_LABEL_LENGTH = 150;

    /** Longueur maximale de l'aide d'un champ (colonne {@code help_text}). */
    public static final int MAX_HELP_LENGTH = 500;

    /** Longueur maximale d'un choix. */
    public static final int MAX_CHOICE_LENGTH = 100;

    /** Champ natif déclaré par un service pour un type d'objet. */
    public record SystemField(String objectType, String key, String label, FieldType type, boolean required, int order) {
    }

    private final FieldDefinitionRepository repository;
    private final List<SystemField> systemFields;
    private final Set<String> objectTypes;

    /**
     * @param repository   persistance
     * @param systemFields champs natifs déclarés par le service
     * @param objectTypes  types d'objet acceptés (vide = ceux des champs système)
     */
    public FieldDefinitionService(FieldDefinitionRepository repository, List<SystemField> systemFields,
                                  Set<String> objectTypes) {
        this.repository = repository;
        this.systemFields = systemFields;
        Set<String> types = new LinkedHashSet<>(objectTypes);
        systemFields.forEach(f -> types.add(f.objectType()));
        this.objectTypes = types;
    }

    /** @return types d'objet gérés */
    public Set<String> objectTypes() {
        return objectTypes;
    }

    /**
     * Liste les définitions, en créant au besoin les champs système du tenant.
     *
     * @param tenantId   tenant
     * @param objectType type d'objet
     * @return définitions (actives ou non) triées
     */
    public List<FieldDefinition> list(String tenantId, String objectType) {
        requireType(objectType);
        for (SystemField f : systemFields) {
            if (f.objectType().equals(objectType) && repository.findByKey(tenantId, objectType, f.key()).isEmpty()) {
                repository.insert(new FieldDefinition(null, tenantId, objectType, f.key(), f.label(), null, f.type(),
                    f.required(), List.of(), FieldRules.NONE, f.order(), true, true, Set.of(), Set.of(), false, false, 1, null));
            }
        }
        return repository.findAll(tenantId, objectType);
    }

    /**
     * Crée un champ configurable.
     *
     * @param tenantId tenant
     * @param draft    définition (clé, type, libellé, contraintes…)
     * @return définition enregistrée
     */
    public FieldDefinition create(String tenantId, FieldDefinition draft) {
        requireType(draft.objectType());
        if (draft.fieldKey() == null || !KEY.matcher(draft.fieldKey()).matches()) {
            throw new FieldException(HttpStatus.BAD_REQUEST,
                "Clé invalide : minuscules, chiffres et _ (2 à 50 caractères, première lettre obligatoire)");
        }
        if (draft.label() == null || draft.label().isBlank() || draft.type() == null) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Libellé et type obligatoires");
        }
        if (repository.findByKey(tenantId, draft.objectType(), draft.fieldKey()).isPresent()) {
            throw new FieldException(HttpStatus.CONFLICT, "Cette clé existe déjà pour ce type d'objet (éventuellement désactivée)");
        }
        requireTexts(draft.label(), draft.helpText());
        requireRoom(tenantId, draft.objectType());
        requirePrintableAllowed(draft.sensitive(), draft.printable());
        List<String> choices = draft.choices() == null ? List.of() : draft.choices();
        validateChoices(draft.type(), choices);
        validateRules(draft);
        return repository.insert(new FieldDefinition(null, tenantId, draft.objectType(), draft.fieldKey(), draft.label().trim(),
            draft.helpText(), draft.type(), draft.required(), choices,
            draft.rules() == null ? FieldRules.NONE : draft.rules(), draft.displayOrder(), false, true,
            nullSafe(draft.readRoles()), nullSafe(draft.writeRoles()), draft.sensitive(), draft.printable(), 1, null));
    }

    /**
     * Modifie un champ (clé et type immuables).
     *
     * @param tenantId tenant
     * @param id       identifiant de la définition
     * @param changes  nouvelles valeurs (libellé, aide, obligatoire, choix, contraintes, ordre, actif, rôles, sensible)
     * @return définition enregistrée
     */
    public FieldDefinition update(String tenantId, UUID id, FieldDefinition changes) {
        FieldDefinition current = repository.findById(tenantId, id)
            .orElseThrow(() -> new FieldException(HttpStatus.NOT_FOUND, "Champ introuvable"));
        if (changes.label() == null || changes.label().isBlank()) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Libellé obligatoire");
        }
        if (current.systemField()) {
            requireTexts(changes.label(), changes.helpText());
            // champ natif : seuls libellé, aide et ordre
            return repository.update(new FieldDefinition(id, tenantId, current.objectType(), current.fieldKey(),
                changes.label().trim(), changes.helpText(), current.type(), current.required(), current.choices(),
                current.rules(), changes.displayOrder(), true, true, current.readRoles(), current.writeRoles(),
                current.sensitive(), current.printable(), current.version(), null));
        }
        requireTexts(changes.label(), changes.helpText());
        requirePrintableAllowed(changes.sensitive(), changes.printable());
        if (changes.active() && !current.active()) {
            requireRoom(tenantId, current.objectType());
        }
        List<String> choices = changes.choices() == null ? List.of() : changes.choices();
        validateChoices(current.type(), choices);
        validateRules(new FieldDefinition(null, null, null, null, null, null, current.type(), false, choices,
            changes.rules(), 0, false, true, Set.of(), Set.of(), false, false, 0, null));
        return repository.update(new FieldDefinition(id, tenantId, current.objectType(), current.fieldKey(),
            changes.label().trim(), changes.helpText(), current.type(), changes.required(), choices,
            changes.rules() == null ? FieldRules.NONE : changes.rules(), changes.displayOrder(), false, changes.active(),
            nullSafe(changes.readRoles()), nullSafe(changes.writeRoles()), changes.sensitive(), changes.printable(),
            current.version(), null));
    }

    /**
     * « Supprime » un champ : il est désactivé, ses valeurs restent stockées.
     *
     * @param tenantId tenant
     * @param id       identifiant de la définition
     * @throws FieldException 409 pour un champ système
     */
    public void deactivate(String tenantId, UUID id) {
        FieldDefinition current = repository.findById(tenantId, id)
            .orElseThrow(() -> new FieldException(HttpStatus.NOT_FOUND, "Champ introuvable"));
        if (current.systemField()) {
            throw new FieldException(HttpStatus.CONFLICT, "Un champ système ne peut pas être supprimé");
        }
        repository.update(new FieldDefinition(id, tenantId, current.objectType(), current.fieldKey(), current.label(),
            current.helpText(), current.type(), current.required(), current.choices(), current.rules(),
            current.displayOrder(), false, false, current.readRoles(), current.writeRoles(), current.sensitive(),
            current.printable(), current.version(), null));
    }

    private static void requirePrintableAllowed(boolean sensitive, boolean printable) {
        if (sensitive && printable) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Un champ sensible ne peut pas être imprimable");
        }
    }

    private void requireType(String objectType) {
        if (objectType == null || !objectTypes.contains(objectType)) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Type d'objet inconnu : " + objectType);
        }
    }

    private static void requireTexts(String label, String helpText) {
        if (label != null && label.trim().length() > MAX_LABEL_LENGTH) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Libellé trop long (" + MAX_LABEL_LENGTH + " caractères au plus)");
        }
        if (helpText != null && helpText.length() > MAX_HELP_LENGTH) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Aide trop longue (" + MAX_HELP_LENGTH + " caractères au plus)");
        }
    }

    private void requireRoom(String tenantId, String objectType) {
        long active = repository.findAll(tenantId, objectType).stream().filter(d -> !d.systemField() && d.active()).count();
        if (active >= MAX_ACTIVE_FIELDS) {
            throw new FieldException(HttpStatus.CONFLICT,
                "Nombre maximal de champs actifs atteint (" + MAX_ACTIVE_FIELDS + ") : désactivez-en avant d'en ajouter");
        }
    }

    private static void validateChoices(FieldType type, List<String> choices) {
        boolean select = type == FieldType.SELECT || type == FieldType.MULTI_SELECT;
        if (select && (choices.isEmpty() || choices.size() > MAX_CHOICES || choices.stream().anyMatch(c -> c == null || c.isBlank())
            || new LinkedHashSet<>(choices).size() != choices.size())) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Un champ à choix exige 1 à " + MAX_CHOICES + " choix distincts non vides");
        }
        if (choices.stream().anyMatch(c -> c != null && c.length() > MAX_CHOICE_LENGTH)) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Un choix ne dépasse pas " + MAX_CHOICE_LENGTH + " caractères");
        }
        if (!select && !choices.isEmpty()) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Les choix ne concernent que les champs à choix");
        }
    }

    private static void validateRules(FieldDefinition d) {
        FieldRules r = d.rules();
        if (r == null) {
            return;
        }
        if (r.pattern() != null) {
            try {
                Pattern.compile(r.pattern());
            } catch (java.util.regex.PatternSyntaxException e) {
                throw new FieldException(HttpStatus.BAD_REQUEST, "Expression régulière invalide");
            }
            if (r.pattern().length() > 200) {
                throw new FieldException(HttpStatus.BAD_REQUEST, "Expression régulière trop longue (200 max)");
            }
        }
        if ((r.maxLength() != null && r.maxLength() > FieldValidator.MAX_TEXT_LENGTH)
            || (r.minLength() != null && r.minLength() > FieldValidator.MAX_TEXT_LENGTH)) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Longueur maximale autorisée : " + FieldValidator.MAX_TEXT_LENGTH);
        }
        if ((r.min() != null && r.max() != null && r.min().compareTo(r.max()) > 0)
            || (r.minLength() != null && r.maxLength() != null && r.minLength() > r.maxLength())) {
            throw new FieldException(HttpStatus.BAD_REQUEST, "Bornes incohérentes");
        }
    }

    private static Set<String> nullSafe(Set<String> s) {
        return s == null ? Set.of() : s;
    }
}
