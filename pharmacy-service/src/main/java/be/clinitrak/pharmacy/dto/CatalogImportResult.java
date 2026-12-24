package be.clinitrak.pharmacy.dto;

import java.util.List;

/**
 * Résultat d'un import de catalogue.
 *
 * @param created  entrées créées
 * @param updated  entrées existantes mises à jour (même nom, dosage et forme)
 * @param failed   lignes en erreur
 * @param errors   détail des erreurs par ligne
 */
public record CatalogImportResult(int created, int updated, int failed, List<String> errors) {}
