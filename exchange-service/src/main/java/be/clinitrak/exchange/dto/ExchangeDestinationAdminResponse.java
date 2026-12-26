package be.clinitrak.exchange.dto;

import java.util.List;
import java.util.UUID;

/**
 * Destination d'échange vue par l'administrateur du tenant.
 *
 * @param id             identifiant
 * @param code           code stable (non modifiable)
 * @param label          libellé affiché au portail
 * @param description    description facultative
 * @param recipientRoles rôles internes (préfixe {@code ROLE_}) qui forment la file commune
 * @param active         proposée au portail
 * @param sortOrder      ordre d'affichage
 */
public record ExchangeDestinationAdminResponse(UUID id, String code, String label, String description,
                                               List<String> recipientRoles, boolean active, int sortOrder) {
}
