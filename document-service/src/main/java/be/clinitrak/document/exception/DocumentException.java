package be.clinitrak.document.exception;

import org.springframework.http.HttpStatus;

/** Erreur métier du document-service avec son statut HTTP. */
public class DocumentException extends RuntimeException {

    private final HttpStatus status;

    /**
     * @param message message destiné à l'appelant
     * @param status  statut HTTP
     */
    public DocumentException(String message, HttpStatus status) {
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
