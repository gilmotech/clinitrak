package be.clinitrak.pharmacy.dto;

/**
 * Bilan d'une synchronisation avec une source officielle.
 *
 * @param created     entrées créées
 * @param updated     entrées modifiées ou réactivées
 * @param deactivated entrées retirées de la source, désormais désactivées
 */
public record CatalogSyncResult(int created, int updated, int deactivated) {}
