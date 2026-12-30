package be.clinitrak.billing.dto;

import java.util.UUID;

/** Destination renvoyée à l'API : jamais le jeton, seulement son existence. */
public record ExportDestinationResponse(UUID id, String name, String url, String headerName, boolean hasToken, boolean hasSigningSecret) {
}
