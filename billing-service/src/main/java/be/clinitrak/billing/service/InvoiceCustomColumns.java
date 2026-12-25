package be.clinitrak.billing.service;

import be.clinitrak.fields.CustomFields;
import be.clinitrak.fields.CustomValuesService;
import be.clinitrak.fields.FieldDefinition;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Accès des profils d'export aux champs configurables des factures (objet {@value #OBJECT_TYPE}). Les droits de lecture par champ
 * sont ceux de l'appelant courant (voir {@link CustomValuesService#valuesFor}) ; en plus, un export automatique ne contient jamais
 * de champ {@code sensitive}. Aucune valeur n'est journalisée.
 */
@Component
@RequiredArgsConstructor
public class InvoiceCustomColumns {

    /** Type d'objet des factures dans le module custom-fields. */
    public static final String OBJECT_TYPE = "INVOICE";

    private final CustomFields customFields;
    private final CustomValuesService values;

    /** @return les champs actifs, non système, que l'appelant peut lire (candidats à une colonne d'export) */
    public List<FieldDefinition> readableDefinitions() {
        return customFields.definitions(OBJECT_TYPE).stream()
            .filter(d -> !d.systemField() && d.active() && customFields.readableField(OBJECT_TYPE, d.fieldKey()).isPresent())
            .toList();
    }

    /**
     * @param key clé du champ
     * @return la définition si le champ est actif, non système et lisible par l'appelant (sinon vide : inconnu et illisible
     *         ne se distinguent pas)
     */
    public Optional<FieldDefinition> definition(String key) {
        return customFields.readableField(OBJECT_TYPE, key);
    }

    /**
     * Valeurs des champs demandés pour tous les documents, en <b>un seul appel groupé</b>.
     *
     * @param ids              identifiants des documents exportés
     * @param keys             clés des champs utilisés par le profil
     * @param excludeSensitive vrai pour un envoi automatique (webhook, planifié) : les champs sensibles sont retirés
     * @return pour chaque document, les valeurs lisibles des seules clés demandées (absentes = non renvoyées)
     */
    public Map<UUID, Map<String, Object>> load(Collection<UUID> ids, Set<String> keys, boolean excludeSensitive) {
        if (keys.isEmpty() || ids.isEmpty()) {
            return Map.of();
        }
        Set<String> allowed = keys;
        if (excludeSensitive) {
            Set<String> sensitive = customFields.definitions(OBJECT_TYPE).stream()
                .filter(FieldDefinition::sensitive).map(FieldDefinition::fieldKey).collect(Collectors.toSet());
            allowed = keys.stream().filter(k -> !sensitive.contains(k)).collect(Collectors.toSet());
        }
        Map<UUID, Map<String, Object>> out = new HashMap<>();
        List<UUID> all = List.copyOf(ids);
        // un appel par tranche de MAX_EXPORT_IDS : un seul appel pour tout export courant, jamais un appel par ligne
        for (int i = 0; i < all.size(); i += CustomValuesService.MAX_EXPORT_IDS) {
            List<UUID> chunk = all.subList(i, Math.min(all.size(), i + CustomValuesService.MAX_EXPORT_IDS));
            for (var e : values.valuesFor(OBJECT_TYPE, chunk).entrySet()) {
                Map<String, Object> kept = new LinkedHashMap<>();
                for (String k : allowed) {
                    if (e.getValue().get(k) != null) {
                        kept.put(k, e.getValue().get(k));
                    }
                }
                out.put(e.getKey(), kept);
            }
        }
        return out;
    }
}
