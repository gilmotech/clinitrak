package be.clinitrak.fields;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Persistance des définitions de champs (une table par service, voir {@code db/changelog/custom-fields/field_definitions.sql}, incluse par le master du service). */
public interface FieldDefinitionRepository {

    /**
     * @param tenantId   tenant
     * @param objectType type d'objet
     * @return toutes les définitions (actives ou non), triées par ordre puis clé
     */
    List<FieldDefinition> findAll(String tenantId, String objectType);

    /** @return la définition du tenant, si elle existe */
    Optional<FieldDefinition> findById(String tenantId, UUID id);

    /** @return la définition par clé, si elle existe */
    Optional<FieldDefinition> findByKey(String tenantId, String objectType, String fieldKey);

    /**
     * Insère une nouvelle définition.
     *
     * @return la définition enregistrée (id et version renseignés)
     */
    FieldDefinition insert(FieldDefinition definition);

    /**
     * Met à jour une définition existante et incrémente sa version.
     *
     * @return la définition enregistrée
     */
    FieldDefinition update(FieldDefinition definition);
}
