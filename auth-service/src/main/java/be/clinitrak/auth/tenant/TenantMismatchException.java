package be.clinitrak.auth.tenant;

/** Tenant explicitement demandé différent du tenant imposé par la licence (installation ON_PREMISE). */
public class TenantMismatchException extends RuntimeException {

    /** @param message motif (sans valeur fournie par le client) */
    public TenantMismatchException(String message) {
        super(message);
    }
}
