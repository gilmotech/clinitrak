package be.clinitrak.document.tenant;

/**
 * Tenant du demandeur, tiré du claim {@code tenantId} du JWT (jamais d'un en-tête modifiable par le client).
 * Alimenté et vidé par le filtre JWT de {@code SecurityConfig}.
 */
public final class TenantContext {

    private static final ThreadLocal<String> CURRENT = new ThreadLocal<>();

    private TenantContext() {
    }

    /**
     * @param tenantId tenant du demandeur
     */
    public static void set(String tenantId) {
        CURRENT.set(tenantId);
    }

    /**
     * @return tenant du demandeur, ou null si le jeton n'en porte pas
     */
    public static String get() {
        return CURRENT.get();
    }

    /** Vide le contexte (fin de requête). */
    public static void clear() {
        CURRENT.remove();
    }
}
