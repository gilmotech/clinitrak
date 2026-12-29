package be.clinitrak.billing.dto;

import java.util.List;
import java.util.UUID;

/** Profil d'export renvoyé à l'API. */
public record ExportProfileResponse(
    UUID id, String name, String description, String format, String granularity, String delimiter, String decimalSeparator,
    boolean creditNoteNegative, List<ExportProfileRequest.Column> columns) {
}
