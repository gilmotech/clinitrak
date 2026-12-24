package be.clinitrak.auth.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * Module du catalogue.
 *
 * @param code        code stable (ex : ETHICS)
 * @param name        nom d'affichage
 * @param description description
 * @param active      false si le module n'est plus commercialisé
 */
@Schema(description = "Module vendable du catalogue")
public record ModuleResponse(String code, String name, String description, boolean active) {
}
