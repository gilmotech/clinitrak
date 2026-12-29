package be.clinitrak.billing.exception;

import org.springframework.http.HttpStatus;

/** Erreur métier du billing-service, portant son statut HTTP. */
public class BillingException extends RuntimeException {

    private final HttpStatus status;

    /**
     * @param message message affiché au client
     * @param status  statut HTTP
     */
    public BillingException(String message, HttpStatus status) {
        super(message);
        this.status = status;
    }

    /** @return statut HTTP */
    public HttpStatus getStatus() {
        return status;
    }
}
