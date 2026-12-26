package be.clinitrak.fields;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

/**
 * API générique des valeurs de champs configurables d'un objet : {@code GET} et {@code PUT}
 * {@code <values-path>/{objectType}/{id}}. Chemin : {@code clinitrak.fields.values-path} (sous le préfixe du module, donc
 * déjà protégé par la passerelle). Un objet d'un autre tenant, supprimé ou inconnu répond 404.
 */
@RestController
@RequestMapping("${clinitrak.fields.values-path:/api/v1/custom-values}")
public class CustomValuesController {

    /**
     * Corps de modification.
     *
     * @param customFields valeurs soumises (clé du champ → valeur ; null supprime la valeur)
     */
    public record Body(Map<String, Object> customFields) {
    }

    private final CustomValuesService service;

    /** @param service lecture et écriture des valeurs */
    public CustomValuesController(CustomValuesService service) {
        this.service = service;
    }

    /**
     * Recherche par valeur exacte d'un champ lisible ; renvoie des identifiants (page de 100 au plus).
     *
     * @param objectType type d'objet
     * @param key        clé du champ
     * @param value      valeur recherchée
     * @param page       page à partir de 0
     * @param size       taille de page (plafonnée à 100)
     * @return identifiants correspondants
     */
    @GetMapping("/{objectType}/search")
    @PreAuthorize("isAuthenticated()")
    public CustomValuesService.SearchResult search(@PathVariable String objectType, @RequestParam String key,
                                                   @RequestParam String value, @RequestParam(defaultValue = "0") int page,
                                                   @RequestParam(defaultValue = "50") int size) {
        return service.search(objectType, key, value, page, size);
    }

    /**
     * @param objectType type d'objet
     * @param id         identifiant
     * @return valeurs lisibles par l'utilisateur courant
     */
    @GetMapping("/{objectType}/{id}")
    @PreAuthorize("isAuthenticated()")
    public Map<String, Object> read(@PathVariable String objectType, @PathVariable UUID id) {
        return service.read(objectType, id);
    }

    /**
     * @param objectType type d'objet
     * @param id         identifiant
     * @param body       valeurs soumises
     * @param auth       utilisateur courant
     * @return valeurs lisibles après modification
     */
    @PutMapping("/{objectType}/{id}")
    @PreAuthorize("isAuthenticated()")
    public Map<String, Object> write(@PathVariable String objectType, @PathVariable UUID id, @RequestBody Body body,
                                     Authentication auth) {
        return service.write(objectType, id, body.customFields(),
            auth.getAuthorities().stream().map(a -> a.getAuthority()).toList());
    }
}
