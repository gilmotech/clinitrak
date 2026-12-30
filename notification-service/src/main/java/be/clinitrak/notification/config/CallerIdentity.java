package be.clinitrak.notification.config;

import java.util.UUID;

/**
 * Identité tirée du JWT, portée par {@code Authentication.getDetails()}.
 *
 * @param userId   claim {@code userId} (null pour un jeton de service)
 * @param tenantId claim {@code tenantId}
 */
public record CallerIdentity(UUID userId, String tenantId) {}
