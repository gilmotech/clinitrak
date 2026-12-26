package be.clinitrak.notification.exception;

import org.springframework.http.HttpStatus;

/** Erreur métier du notification-service avec son statut HTTP. */
public class NotificationException extends RuntimeException {

    private final HttpStatus status;

    /**
     * @param message message destiné à l'appelant
     * @param status  statut HTTP
     */
    public NotificationException(String message, HttpStatus status) {
        super(message);
        this.status = status;
    }

    /**
     * @return statut HTTP
     */
    public HttpStatus getStatus() {
        return status;
    }
}
