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

    /**
     * @param def définition d'un champ configurable de facture
     * @return la colonne « champ personnalisé » correspondante (code {@code custom:<clé>}, niveau document)
     */
    public static ExportColumnInfo ofCustom(be.clinitrak.fields.FieldDefinition def) {
        String kind = switch (def.type()) {
            case NUMBER -> "NUMBER";
            case DATE -> "DATE";
            default -> "TEXT";
        };
        return new ExportColumnInfo(be.clinitrak.billing.export.ProfileExporter.CUSTOM_PREFIX + def.fieldKey(), def.label(), "DOCUMENT", kind);
    }
}
