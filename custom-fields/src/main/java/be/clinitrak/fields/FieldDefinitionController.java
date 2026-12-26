package be.clinitrak.fields;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * API des définitions de champs d'un service. Chemin : {@code clinitrak.fields.base-path} (ex.
 * {@code /api/v1/ethics/field-definitions}). Lecture : tout utilisateur authentifié (les champs inactifs et les
 * rôles ne sont détaillés qu'aux administrateurs) ; écriture : SUPER_ADMIN ou ADMIN_TENANT.
 */
@RestController
@RequestMapping("${clinitrak.fields.base-path:/api/v1/field-definitions}")
public class FieldDefinitionController {

    private final FieldDefinitionService service;
    private final FieldTenantResolver tenantResolver;

    /**
     * @param service        gestion des définitions
     * @param tenantResolver tenant courant
     */
    public FieldDefinitionController(FieldDefinitionService service, FieldTenantResolver tenantResolver) {
        this.service = service;
        this.tenantResolver = tenantResolver;
    }

    /**
     * Liste les champs d'un type d'objet. Un non-administrateur ne voit que les champs actifs qu'il peut lire.
     *
     * @param objectType type d'objet
     * @param auth       utilisateur courant
     * @return définitions
     */
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public List<FieldDefinitionDto.View> list(@RequestParam String objectType, Authentication auth) {
        boolean admin = isAdmin(auth);
        var roles = auth.getAuthorities().stream().map(a -> a.getAuthority()).toList();
        return service.list(tenantResolver.tenantId(), objectType).stream()
            .filter(d -> admin || (d.active() && FieldValidator.canRead(d, roles)))
            .map(FieldDefinitionDto.View::of).toList();
    }

    /**
     * Crée un champ configurable.
     *
     * @param body définition
     * @return 201 avec le champ
     */
    @PostMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN_TENANT')")
    public ResponseEntity<FieldDefinitionDto.View> create(@Valid @RequestBody FieldDefinitionDto.Create body) {
        FieldDefinition created = service.create(tenantResolver.tenantId(), new FieldDefinition(null, null,
            body.objectType(), body.fieldKey(), body.label(), body.helpText(), body.type(), body.required(),
            body.choices(), body.rules(), body.displayOrder(), false, true, body.readRoles(), body.writeRoles(),
            body.sensitive(), body.printable(), 1, null));
        return ResponseEntity.status(HttpStatus.CREATED).body(FieldDefinitionDto.View.of(created));
    }

    /**
     * Modifie un champ (clé et type immuables ; champ système : libellé, aide et ordre seulement).
     *
     * @param id   identifiant
     * @param body nouvelles valeurs
     * @return le champ à jour
     */
    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN_TENANT')")
    public FieldDefinitionDto.View update(@PathVariable UUID id, @Valid @RequestBody FieldDefinitionDto.Update body) {
        return FieldDefinitionDto.View.of(service.update(tenantResolver.tenantId(), id, new FieldDefinition(id, null,
            null, null, body.label(), body.helpText(), null, body.required(), body.choices(), body.rules(),
            body.displayOrder(), false, body.active(), body.readRoles(), body.writeRoles(), body.sensitive(),
            body.printable(), 0, null)));
    }

    /**
     * Désactive un champ (valeurs conservées). 409 pour un champ système.
     *
     * @param id identifiant
     * @return 204
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN_TENANT')")
    public ResponseEntity<Void> deactivate(@PathVariable UUID id) {
        service.deactivate(tenantResolver.tenantId(), id);
        return ResponseEntity.noContent().build();
    }

    private static boolean isAdmin(Authentication auth) {
        return auth.getAuthorities().stream()
            .anyMatch(a -> a.getAuthority().equals("ROLE_SUPER_ADMIN") || a.getAuthority().equals("ROLE_ADMIN_TENANT"));
    }
}
