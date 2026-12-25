package be.clinitrak.fields;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Accès aux valeurs {@code custom_fields} d'une ligne (abstraction de la base, pour les tests). */
public interface CustomValuesStore {

    /**
     * Valeurs stockées d'une ligne.
     *
     * @param values     contenu de {@code custom_fields} (jamais null)
     * @param guardValue valeur de la colonne de garde demandée (null si aucune garde)
     */
    record Row(Map<String, Object> values, String guardValue) {
    }

    /**
     * @param table       table
     * @param id          identifiant de la ligne
     * @param tenantId    tenant courant (la ligne doit lui appartenir)
     * @param guardColumn colonne de garde à lire, ou null
     * @return la ligne, ou vide si elle n'existe pas, est supprimée ou appartient à un autre tenant
     */
    Optional<Row> find(String table, UUID id, String tenantId, String guardColumn);

    /**
     * Remplace {@code custom_fields} d'une ligne.
     *
     * @param table       table
     * @param id          identifiant
     * @param tenantId    tenant courant
     * @param values      nouvelles valeurs complètes
     * @param guardColumn colonne de garde, ou null
     * @param guardValues valeurs autorisées de la colonne de garde
     * @return vrai si la ligne a été modifiée
     */
    boolean update(String table, UUID id, String tenantId, Map<String, Object> values, String guardColumn,
                   Collection<String> guardValues);
}
