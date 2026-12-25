package be.clinitrak.billing.dto;

import be.clinitrak.billing.export.ExportColumn;

/**
 * Colonne du catalogue d'export.
 *
 * @param code  code stable
 * @param label libellé
 * @param level DOCUMENT ou LINE
 * @param kind  TEXT, NUMBER ou DATE
 */
public record ExportColumnInfo(String code, String label, String level, String kind) {

    /** @return la description d'une colonne du catalogue */
    public static ExportColumnInfo of(ExportColumn c) {
        return new ExportColumnInfo(c.code(), c.label(), c.level().name(), c.kind().name());
    }
}
